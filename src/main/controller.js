// Lógica central: liga o mascote, o balão, o Gmail e as dicas.
import { clipboard, shell } from 'electron';
import { getSettings, setSettings } from './store.js';
import { getActiveWindow } from './context/activeWindow.js';
import { tipModeA } from './tips/modeA.js';
import { tipModeB } from './tips/modeB.js';
import { getMascotWindow, setMascotState, setMascotPaused, toggleMascot } from './windows/mascotWindow.js';
import { showBubble, hideBubble, isBubbleVisible } from './windows/bubbleWindow.js';
import { openSettings, notifySettings } from './windows/settingsWindow.js';
import { refreshTray } from './tray.js';
import { checkNow, resetCheckpoint } from './gmail/poller.js';

let lastExternalWindow = null; // última janela "de fora" que estava ativa
let busy = false; // gerando dica no Modo A
let bubbleKind = null; // o que o balão está mostrando agora
let pendingMail = null; // e-mail que chegou enquanto uma dica estava aberta
let alertTimer = null;
let authErrorShown = false;
let lastMail = null; // último aviso de e-mail mostrado (para agrupar)

// ---------------- Janela ativa ----------------

/** Lê a janela ativa e guarda, se não for o próprio Clawdy. */
export async function snapshotActiveWindow() {
  const w = await getActiveWindow();
  if (w && w.pid !== process.pid && !/^Clawdy( |$)/.test(w.title)) lastExternalWindow = w;
  return lastExternalWindow;
}

// ---------------- Balão ----------------

function show(payload) {
  bubbleKind = payload.kind;
  showBubble(payload);
}

/** Chamado quando o balão é fechado (pelo X, pelo tempo ou por uma ação). */
export function onBubbleHidden() {
  hideBubble();
  bubbleKind = null;
  if (pendingMail) {
    const mail = pendingMail;
    pendingMail = null;
    setTimeout(() => notifyMail(mail), 400);
  }
}

// ---------------- Dicas (clique no mascote) ----------------

export async function handleMascotClick({ force = false } = {}) {
  if (busy) return; // já está pensando
  // Clicar com uma dica/aviso aberto fecha o balão (exceto e-mail, que vira dica).
  if (!force && isBubbleVisible() && bubbleKind && bubbleKind !== 'email' && bubbleKind !== 'emails') {
    onBubbleHidden();
    return;
  }
  await snapshotActiveWindow();
  const win = lastExternalWindow;

  if (getSettings().tipMode === 'B') {
    try {
      show(await tipModeB(win));
    } catch (err) {
      show({ kind: 'info', title: 'Ops!', text: err.message, actions: [] });
    }
    notifySettings('usage:changed');
    return;
  }

  busy = true;
  try {
    const payload = await tipModeA(win, {
      force,
      onThinking: () => {
        setMascotState('thinking');
        show({ kind: 'thinking', app: win ? win.webApp || win.app : 'sua tela' });
      },
    });
    show(payload);
  } catch (err) {
    show({ kind: 'info', title: 'Ops!', text: err.message, actions: [{ id: 'retry', label: 'Tentar de novo' }] });
  } finally {
    busy = false;
    setMascotState('idle');
    notifySettings('usage:changed');
  }
}

/** Botões do balão. */
export async function handleBubbleAction(id, data) {
  switch (id) {
    case 'copyPrompt':
      clipboard.writeText(String(data || ''));
      break; // o balão mostra "Copiado!" sozinho
    case 'regenerate':
    case 'retry':
      await handleMascotClick({ force: true });
      break;
    case 'switchToB':
      setTipMode('B');
      await handleMascotClick({ force: true });
      break;
    case 'openUrl':
      if (/^https:\/\//.test(String(data))) shell.openExternal(String(data));
      onBubbleHidden();
      break;
    case 'showFile':
      shell.showItemInFolder(String(data));
      break;
    case 'openSettings':
      openSettings();
      onBubbleHidden();
      break;
    default:
      onBubbleHidden();
  }
}

// ---------------- E-mails ----------------

/** Junta dois avisos de e-mail num só ("N e-mails novos"). */
function mergeMail(a, b) {
  const items = [...(a.items || [a]), ...(b.items || [b])];
  const count = (a.count || 1) + (b.count || 1);
  return { kind: 'emails', count, items: items.slice(0, 3), url: b.url?.replace(/#inbox\/.*/, '#inbox') || a.url };
}

export function notifyMail(payload) {
  if (getSettings().notificationsPaused) return;
  // Não atropela uma dica aberta: o e-mail aparece quando ela fechar.
  if (busy || (isBubbleVisible() && (bubbleKind === 'tip' || bubbleKind === 'thinking'))) {
    pendingMail = pendingMail ? mergeMail(pendingMail, payload) : payload;
    return;
  }
  // Se já havia um aviso de e-mail na tela, agrupa.
  if (isBubbleVisible() && (bubbleKind === 'email' || bubbleKind === 'emails') && lastMail) {
    payload = mergeMail(lastMail, payload);
  }
  lastMail = payload;
  setMascotState('alert');
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { if (!busy) setMascotState('idle'); }, 6000);
  show(payload);
}
export function notifyMailError(kind, message) {
  if (kind === 'auth') {
    if (authErrorShown) return;
    authErrorShown = true;
    show({ kind: 'info', title: 'Gmail desconectado', text: message, actions: [{ id: 'openSettings', label: 'Abrir configurações' }] });
  } else {
    console.warn('[clawdy]', message);
  }
}

export function resetAuthError() {
  authErrorShown = false;
}

// ---------------- Ações do menu da bandeja ----------------

export function setPaused(paused) {
  setSettings({ notificationsPaused: paused });
  if (!paused) resetCheckpoint(); // ignora o que chegou durante a pausa
  setMascotPaused(paused);
  refreshTray();
  notifySettings('settings:changed');
}

export function setTipMode(mode) {
  setSettings({ tipMode: mode === 'B' ? 'B' : 'A' });
  refreshTray();
  notifySettings('settings:changed');
}

export async function checkMailNow() {
  const n = await checkNow({ force: true });
  if (n === 0) show({ kind: 'info', title: 'Tudo em dia!', text: 'Nenhum e-mail novo na Caixa de Entrada (Principal).', actions: [] });
}

export function toggleMascotAndBubble() {
  const visible = toggleMascot();
  if (!visible) onBubbleHidden();
  refreshTray();
}

export function isMascotVisible() {
  return !!getMascotWindow()?.isVisible();
}

/** Balão de boas-vindas na primeira execução. */
export function welcome() {
  show({
    kind: 'info',
    title: 'Oi, eu sou o Clawdy!',
    text: 'Clique em mim para receber dicas do Claude sobre o que você está fazendo. Para eu avisar seus e-mails, conecte o Gmail nas configurações.',
    actions: [{ id: 'openSettings', label: 'Configurar' }, { id: 'close', label: 'Depois' }],
  });
}
