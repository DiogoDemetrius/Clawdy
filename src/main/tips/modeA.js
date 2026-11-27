// Modo A: "Dica no balão" — chama o Claude Code (claude -p) e mostra 3 dicas.
import { runClaude } from './claudeCli.js';
import { buildTipPrompt } from './promptBuilder.js';
import { getCachedTip, setCachedTip } from './cache.js';
import { captureWindow, discardCapture } from '../context/capture.js';
import { getSettings, countTip } from '../store.js';
import { IS_WIN } from '../constants.js';

/** Extrai {dicas, prompt} da resposta; tolera texto em volta ou bloco ```json. */
function parseTip(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const j = JSON.parse(m[0]);
      const dicas = (Array.isArray(j.dicas) ? j.dicas : []).map(String).filter(Boolean).slice(0, 3);
      if (dicas.length) return { tips: dicas, prompt: String(j.prompt || '') };
    } catch { /* cai no plano B */ }
  }
  // Plano B: usa o texto como veio, em até 3 linhas.
  const lines = text.split('\n').map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean);
  return { tips: lines.slice(0, 3), prompt: '' };
}

/** Balão de ajuda quando o Claude Code não está instalado ou logado. */
export function helpPayload(reason) {
  const install = IS_WIN
    ? 'No PowerShell: irm https://claude.ai/install.ps1 | iex'
    : 'No terminal: curl -fsSL https://claude.ai/install.sh | bash';
  if (reason === 'notInstalled') {
    return {
      kind: 'info',
      title: 'Claude Code não encontrado',
      text: `Para o Modo A, instale o Claude Code. ${install}. Depois rode "claude" uma vez e faça login com sua conta Pro/Max.`,
      actions: [
        { id: 'switchToB', label: 'Usar Modo B' },
        { id: 'openUrl', label: 'Como instalar', data: 'https://docs.claude.com/en/docs/claude-code/setup' },
        { id: 'openSettings', label: 'Escolher caminho' },
      ],
    };
  }
  return {
    kind: 'info',
    title: 'Claude Code sem login',
    text: 'Abra um terminal, rode "claude" e digite /login para entrar com sua assinatura Pro/Max. Depois clique em mim de novo.',
    actions: [
      { id: 'switchToB', label: 'Usar Modo B' },
      { id: 'retry', label: 'Tentar de novo' },
    ],
  };
}

/**
 * Gera (ou busca do cache) a dica para a janela.
 * @param {object|null} win  janela ativa
 * @param {{force?:boolean, onThinking?:Function}} opts
 */
export async function tipModeA(win, { force = false, onThinking = () => {} } = {}) {
  const label = win ? (win.webApp || win.app) : 'sua tela';
  if (!force) {
    const hit = getCachedTip(win);
    if (hit) return { kind: 'tip', app: label, tips: hit.tips, prompt: hit.prompt, cached: true };
  }

  onThinking();
  const capture = getSettings().capture ? await captureWindow(win, 'temp').catch(() => null) : null;
  try {
    const res = await runClaude(buildTipPrompt(win, capture?.file), { imageDir: capture?.dir || null });
    if (!res.ok) {
      if (res.reason === 'notInstalled' || res.reason === 'notLoggedIn') return helpPayload(res.reason);
      return {
        kind: 'info',
        title: res.reason === 'timeout' ? 'Demorou demais…' : 'Não consegui gerar a dica',
        text: res.message,
        actions: [{ id: 'retry', label: 'Tentar de novo' }, { id: 'switchToB', label: 'Usar Modo B' }],
      };
    }
    const tip = parseTip(res.text);
    setCachedTip(win, tip);
    countTip('A');
    return { kind: 'tip', app: label, ...tip, cached: false };
  } finally {
    await discardCapture(capture); // o print temporário é sempre apagado
  }
}
