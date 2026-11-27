// Janela do balão de fala. Fica ao lado do mascote (acima, ou abaixo se não
// houver espaço) e acompanha o mascote quando ele é arrastado.
import path from 'node:path';
import { BrowserWindow, screen } from 'electron';
import { PRELOAD_DIR, RENDERER_DIR, IS_WIN } from '../constants.js';
import { getMascotWindow } from './mascotWindow.js';

const WIDTH = 320; // largura da janela (o cartão tem 300 + margens para sombra/ponteiro)
const GAP = -6; // distância entre o balão e o mascote

let win = null;
let height = 120;
let ready = null;
let wantVisible = false; // só mostra a janela depois de um showBubble()

export function createBubbleWindow() {
  win = new BrowserWindow({
    width: WIDTH,
    height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    show: false,
    title: 'Clawdy - balão',
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'bubble.cjs'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // o balão precisa reagir mesmo escondido
    },
  });
  win.setAlwaysOnTop(true, IS_WIN ? 'screen-saver' : 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  ready = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  win.loadFile(path.join(RENDERER_DIR, 'bubble', 'index.html'));
  // Em modo --dev, repassa erros do balão para o terminal.
  if (process.argv.includes('--dev')) {
    win.webContents.on('console-message', (e) => console.log('[balão]', e.message));
  }
  win.on('closed', () => { win = null; });
  return win;
}

/** Calcula onde o balão deve ficar em relação ao mascote. */
export function positionBubble() {
  const mascot = getMascotWindow();
  if (!win || !mascot) return;
  const m = mascot.getBounds();
  const a = screen.getDisplayMatching(m).workArea;
  const centerX = m.x + m.width / 2;

  // Horizontal: centralizado no mascote, mas sem sair da tela.
  let x = Math.round(centerX - WIDTH / 2);
  x = Math.min(Math.max(x, a.x + 4), a.x + a.width - WIDTH - 4);

  // Vertical: acima do mascote; se não couber, abaixo.
  let side = 'above';
  let y = m.y - height - GAP;
  if (y < a.y) { side = 'below'; y = m.y + m.height + GAP; }
  y = Math.min(Math.max(y, a.y), a.y + a.height - height);

  win.setBounds({ x, y, width: WIDTH, height });
  // Posição do "rabinho" do balão, apontando para o mascote.
  win.webContents.send('bubble:place', { side, tailX: Math.round(centerX - x) });
}

/** Mostra um balão. payload: { kind: 'email'|'emails'|'tip'|'info'|'thinking', ... } */
export async function showBubble(payload) {
  if (!win) return;
  await ready;
  wantVisible = true;
  win.webContents.send('bubble:show', payload);
  // A janela aparece quando o conteúdo avisar sua altura (resizeBubble).
}

export function resizeBubble(h) {
  if (!win) return;
  height = Math.max(60, Math.min(Math.round(h), 600));
  positionBubble();
  if (wantVisible && !win.isVisible() && getMascotWindow()?.isVisible()) win.showInactive();
}

export function hideBubble() {
  wantVisible = false;
  win?.hide();
}

export function isBubbleVisible() {
  return wantVisible && !!win?.isVisible();
}
