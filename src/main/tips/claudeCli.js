// Integração com o Claude Code CLI instalado no computador.
// Usa a assinatura Pro/Max do usuário (login do Claude Code), NUNCA chave de API.
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSettings } from '../store.js';
import { IS_WIN, CLAUDE_TIMEOUT_MS } from '../constants.js';

const HOME = os.homedir();

// Locais comuns de instalação (instalador nativo, npm, Homebrew/Linuxbrew...).
function candidatePaths() {
  if (IS_WIN) {
    const appData = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
    return [
      path.join(HOME, '.local', 'bin', 'claude.exe'),
      path.join(local, 'Programs', 'claude', 'claude.exe'),
      path.join(appData, 'npm', 'claude.cmd'),
      path.join(HOME, '.claude', 'local', 'claude.cmd'),
    ];
  }
  return [
    path.join(HOME, '.local', 'bin', 'claude'),
    path.join(HOME, '.claude', 'local', 'claude'),
    path.join(HOME, '.npm-global', 'bin', 'claude'),
    '/usr/local/bin/claude',
    '/usr/bin/claude',
    '/home/linuxbrew/.linuxbrew/bin/claude',
  ];
}

function exec(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, windowsHide: true, ...opts }, (err, stdout, stderr) =>
      resolve({ err, stdout: String(stdout || ''), stderr: String(stderr || '') }));
  });
}

/** Procura o executável do Claude Code. Retorna o caminho ou null. */
export async function findClaude() {
  const manual = getSettings().claudePath;
  if (manual && fs.existsSync(manual)) return manual;

  for (const p of candidatePaths()) if (fs.existsSync(p)) return p;

  // Último recurso: perguntar ao sistema (PATH).
  if (IS_WIN) {
    const { stdout } = await exec('where.exe', ['claude']);
    const lines = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return lines.find((l) => /\.exe$/i.test(l)) || lines.find((l) => /\.cmd$/i.test(l)) || null;
  }
  // Shell de login: o PATH do usuário pode não estar disponível quando o app inicia com o sistema.
  const { stdout } = await exec(process.env.SHELL || '/bin/bash', ['-lc', 'command -v claude']);
  const found = stdout.trim().split('\n').pop();
  return found && fs.existsSync(found) ? found : null;
}

/** Ambiente limpo: remove chaves de API para forçar o uso da assinatura. */
function cleanEnv() {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

/** Há credenciais de login do Claude Code neste computador? */
function hasLoginCredentials() {
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return true;
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
  return fs.existsSync(path.join(dir, '.credentials.json'));
}

/**
 * Status para a tela de configurações e para o Modo A.
 * loggedIn: true | false | null (null = não dá para saber sem chamar o Claude).
 */
export async function claudeStatus() {
  const bin = await findClaude();
  if (!bin) return { installed: false, path: null, version: null, loggedIn: false };
  const useShell = IS_WIN && /\.(cmd|bat)$/i.test(bin);
  const { err, stdout } = await exec(useShell ? `"${bin}"` : bin, ['--version'], { shell: useShell, env: cleanEnv() });
  if (err) return { installed: false, path: bin, version: null, loggedIn: false, error: err.message };
  return { installed: true, path: bin, version: stdout.trim(), loggedIn: hasLoginCredentials() ? true : null };
}

// Mensagens típicas de "não está logado".
const AUTH_ERROR = /invalid api key|please run \/login|not logged in|login required|authentication|unauthorized|401|oauth token/i;

/** Mata o processo (e filhos, no Windows). */
function killTree(child) {
  if (!child.pid) return;
  if (IS_WIN) execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
  else child.kill('SIGKILL');
}

function spawnClaude(bin, args, prompt, cwd) {
  return new Promise((resolve) => {
    const useShell = IS_WIN && /\.(cmd|bat)$/i.test(bin);
    // Com shell (claude.cmd) precisamos colocar aspas manualmente nos argumentos.
    const q = (a) => (useShell && (a === '' || /[\s"]/.test(a)) ? `"${a.replace(/"/g, '')}"` : a);
    const child = spawn(useShell ? `"${bin}"` : bin, args.map(q), {
      cwd,
      env: cleanEnv(),
      shell: useShell,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, CLAUDE_TIMEOUT_MS);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: err.message, timedOut }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr, timedOut }); });
    // O prompt vai pela entrada padrão: evita limites e problemas de aspas na linha de comando.
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
  });
}

/**
 * Executa `claude -p` em modo não interativo.
 * @returns {Promise<{ok:true,text:string}|{ok:false,reason:'notInstalled'|'notLoggedIn'|'timeout'|'error',message:string}>}
 */
export async function runClaude(prompt, { imageDir = null } = {}) {
  const bin = await findClaude();
  if (!bin) return { ok: false, reason: 'notInstalled', message: 'Claude Code não encontrado.' };

  const cwd = imageDir || os.tmpdir();
  // Sem ferramentas, a não ser "Read" para ler o print (e só na pasta temporária).
  const toolArgs = imageDir
    ? ['--tools', 'Read', '--allowedTools', 'Read', '--add-dir', imageDir]
    : ['--tools', ''];
  const full = ['-p', '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', ...toolArgs];

  let r = await spawnClaude(bin, full, prompt, cwd);
  // Versões antigas do Claude Code podem não conhecer alguma opção: tenta o mínimo.
  if (r.code !== 0 && /unknown option|unrecognized|error: option/i.test(r.stderr)) {
    const minimal = ['-p', '--output-format', 'json', ...(imageDir ? ['--allowedTools', 'Read', '--add-dir', imageDir] : [])];
    r = await spawnClaude(bin, minimal, prompt, cwd);
  }

  if (r.timedOut) return { ok: false, reason: 'timeout', message: 'O Claude demorou mais de 60 s para responder.' };

  let parsed = null;
  try { parsed = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* resposta não-JSON */ }
  const text = parsed?.result ?? r.stdout.trim();
  const isError = r.code !== 0 || parsed?.is_error;

  if (isError) {
    const msg = `${text}\n${r.stderr}`.trim();
    if (AUTH_ERROR.test(msg)) return { ok: false, reason: 'notLoggedIn', message: msg.slice(0, 300) };
    return { ok: false, reason: 'error', message: msg.slice(0, 300) || `Código de saída ${r.code}` };
  }
  return { ok: true, text };
}
