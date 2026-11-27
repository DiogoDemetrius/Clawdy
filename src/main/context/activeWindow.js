// Descobre qual janela está ativa (app + título).
// - Windows: chama a API do Windows (user32/kernel32) via koffi, sem compilar nada.
// - Linux (X11): usa o utilitário "xprop", presente na maioria das distros.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { IS_WIN, IS_LINUX } from '../constants.js';

// Nomes amigáveis para executáveis/classes conhecidos.
const FRIENDLY = {
  chrome: 'Google Chrome', 'google-chrome': 'Google Chrome', chromium: 'Chromium', 'chromium-browser': 'Chromium',
  msedge: 'Microsoft Edge', 'microsoft-edge': 'Microsoft Edge', firefox: 'Firefox', brave: 'Brave', 'brave-browser': 'Brave',
  opera: 'Opera', vivaldi: 'Vivaldi', code: 'VS Code', 'code - oss': 'VS Code', cursor: 'Cursor',
  excel: 'Microsoft Excel', winword: 'Microsoft Word', powerpnt: 'Microsoft PowerPoint', outlook: 'Microsoft Outlook',
  olk: 'Outlook (novo)', onenote: 'OneNote', 'ms-teams': 'Microsoft Teams', teams: 'Microsoft Teams',
  whatsapp: 'WhatsApp Desktop', 'whatsapp.root': 'WhatsApp Desktop', trello: 'Trello', slack: 'Slack',
  notion: 'Notion', figma: 'Figma', discord: 'Discord', telegram: 'Telegram', spotify: 'Spotify', obsidian: 'Obsidian',
  explorer: 'Explorador de Arquivos', windowsterminal: 'Windows Terminal', powershell: 'PowerShell', cmd: 'Prompt de Comando',
  notepad: 'Bloco de Notas', 'notepad++': 'Notepad++', acrord32: 'Adobe Acrobat', acrobat: 'Adobe Acrobat',
  photoshop: 'Photoshop', illustrator: 'Illustrator', soffice: 'LibreOffice', 'libreoffice': 'LibreOffice',
  claude: 'Claude Desktop', 'claude-desktop': 'Claude Desktop',
  nautilus: 'Arquivos', dolphin: 'Dolphin', 'gnome-terminal-server': 'Terminal', konsole: 'Konsole',
};

const BROWSERS = new Set(['Google Chrome', 'Chromium', 'Microsoft Edge', 'Firefox', 'Brave', 'Opera', 'Vivaldi']);

// Apps web reconhecidos pelo título da aba do navegador.
const WEB_APPS = [
  [/whatsapp/i, 'WhatsApp Web'], [/trello/i, 'Trello'], [/gmail|caixa de entrada|inbox/i, 'Gmail'],
  [/google (docs|documentos)|- documentos google/i, 'Google Docs'], [/planilhas google|google sheets/i, 'Google Sheets'],
  [/apresentações google|google slides/i, 'Google Slides'], [/notion/i, 'Notion'], [/youtube/i, 'YouTube'],
  [/linkedin/i, 'LinkedIn'], [/github/i, 'GitHub'], [/canva/i, 'Canva'], [/figma/i, 'Figma'], [/jira/i, 'Jira'],
  [/instagram/i, 'Instagram'], [/outlook/i, 'Outlook Web'], [/chatgpt/i, 'ChatGPT'], [/claude/i, 'Claude'],
];

function friendlyName(raw) {
  const key = String(raw || '').toLowerCase().replace(/\.exe$/, '');
  return FRIENDLY[key] || raw || 'Aplicativo desconhecido';
}

/** Completa o objeto com o nome amigável e o "app web" (se for navegador). */
function enrich(info) {
  const app = friendlyName(info.exe);
  let webApp = null;
  if (BROWSERS.has(app)) {
    webApp = WEB_APPS.find(([re]) => re.test(info.title))?.[1] || null;
  }
  return { ...info, app, webApp };
}

// ---------------- Windows ----------------
let win32 = null;
async function loadWin32() {
  if (win32) return win32;
  const koffi = (await import('koffi')).default;
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');
  win32 = {
    GetForegroundWindow: user32.func('intptr __stdcall GetForegroundWindow()'),
    GetWindowTextW: user32.func('int __stdcall GetWindowTextW(intptr hWnd, _Out_ uint8_t *buf, int max)'),
    GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hWnd, _Out_ uint32 *pid)'),
    OpenProcess: kernel32.func('intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
    QueryFullProcessImageNameW: kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr h, uint32 flags, _Out_ uint8_t *buf, _Inout_ uint32 *size)'),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(intptr h)'),
  };
  return win32;
}

async function activeWindowWin() {
  const w = await loadWin32();
  const hwnd = w.GetForegroundWindow();
  if (!hwnd) return null;

  const titleBuf = Buffer.alloc(1024);
  const len = w.GetWindowTextW(hwnd, titleBuf, 512);
  const title = titleBuf.toString('utf16le', 0, len * 2);

  const pidOut = [0];
  w.GetWindowThreadProcessId(hwnd, pidOut);
  const pid = pidOut[0];

  let exePath = '';
  const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  const h = w.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
  if (h) {
    const buf = Buffer.alloc(2048);
    const size = [1024];
    if (w.QueryFullProcessImageNameW(h, 0, buf, size)) exePath = buf.toString('utf16le', 0, size[0] * 2);
    w.CloseHandle(h);
  }
  const exe = exePath ? path.win32.basename(exePath) : '';
  // id no formato do desktopCapturer do Electron ("window:<HWND>:0").
  return enrich({ id: String(hwnd), pid, title, exe, exePath });
}

// ---------------- Linux (X11) ----------------
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 3000, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (err, stdout) =>
      err ? reject(err) : resolve(stdout));
  });
}

/** Converte a string entre aspas do xprop (com escapes \" e \\, e octais \303) em texto. */
function unquoteXprop(s) {
  const inner = s.replace(/^"|"$/g, '');
  const bytes = [];
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '\\' && /[0-7]{3}/.test(inner.slice(i + 1, i + 4))) {
      bytes.push(parseInt(inner.slice(i + 1, i + 4), 8)); i += 3;
    } else if (ch === '\\' && i + 1 < inner.length) {
      bytes.push(...Buffer.from(inner[++i], 'utf8'));
    } else {
      bytes.push(...Buffer.from(ch, 'utf8'));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

async function activeWindowX11() {
  const root = await run('xprop', ['-root', '_NET_ACTIVE_WINDOW']);
  const hex = root.match(/window id # (0x[0-9a-f]+)/i)?.[1];
  if (!hex || hex === '0x0') return null;
  const out = await run('xprop', ['-id', hex, '_NET_WM_NAME', 'WM_NAME', 'WM_CLASS', '_NET_WM_PID']);
  const get = (prop) => out.match(new RegExp(`^${prop}\\([^)]*\\) = (.*)$`, 'm'))?.[1];

  const rawTitle = get('_NET_WM_NAME') || get('WM_NAME') || '""';
  const title = rawTitle.startsWith('"') ? unquoteXprop(rawTitle) : '';
  // WM_CLASS = "instancia", "Classe"  -> usamos a instância (ex.: "google-chrome")
  const classes = (get('WM_CLASS') || '').match(/"([^"]*)"/g)?.map(unquoteXprop) || [];
  const pid = Number(get('_NET_WM_PID')) || 0;
  let exe = classes[0] || '';
  if (pid) {
    try { exe = (await run('ps', ['-p', String(pid), '-o', 'comm='])).trim() || exe; } catch { /* ok */ }
  }
  const app = friendlyName(classes[0]) !== classes[0] ? classes[0] : exe;
  // desktopCapturer usa o XID em decimal: "window:<XID>:0".
  return enrich({ id: String(parseInt(hex, 16)), pid, title, exe: app || exe, exePath: '' });
}

/**
 * Retorna { id, pid, title, exe, app, webApp } da janela ativa, ou null.
 * Erros são tratados aqui: na falha, devolve null.
 */
export async function getActiveWindow() {
  try {
    if (IS_WIN) return await activeWindowWin();
    if (IS_LINUX) {
      if (process.env.XDG_SESSION_TYPE === 'wayland' && !process.env.DISPLAY) return null;
      return await activeWindowX11();
    }
  } catch (err) {
    console.warn('[clawdy] Não foi possível ler a janela ativa:', err.message);
  }
  return null;
}
