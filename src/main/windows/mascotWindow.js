// Janela do mascote: sem borda, fundo transparente, sempre no topo,
// sem barra de tarefas e SEM pegar o foco (assim o clique não "rouba"
// a janela ativa que queremos identificar).
import path from 'node:path';
import { BrowserWindow, screen } from 'electron';
import { store } from '../store.js';
import { MASCOT_SIZE, PRELOAD_DIR, RENDERER_DIR, IS_WIN } from '../constants.js';

let win = null;

/** Posição salva, se ainda estiver dentro de algum monitor; senão, canto inferior direito. */
function initialPosition() {
  const saved = store.get('position');
  if (saved) {
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      saved.x >= a.x - 40 && saved.y >= a.y - 40 &&
      saved.x + MASCOT_SIZE.width <= a.x + a.width + 40 &&
      saved.y + MASCOT_SIZE.height <= a.y + a.height + 40);
    if (visible) return saved;
  }
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - MASCOT_SIZE.width - 24, y: a.y + a.height - MASCOT_SIZE.height - 24 };
}

export function createMascotWindow() {
  const { x, y } = initialPosition();
  win = new BrowserWindow({
    ...MASCOT_SIZE,
    x, y,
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
    title: 'Clawdy',
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'mascot.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // No Windows, o nível "screen-saver" mantém o mascote acima até da barra de tarefas.
  win.setAlwaysOnTop(true, IS_WIN ? 'screen-saver' : 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(RENDERER_DIR, 'mascot', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
  win.on('closed', () => { win = null; });
  return win;
}

export function getMascotWindow() {
  return win;
}

/** Move o mascote (durante o arraste), mantendo-o dentro da área visível. */
export function moveMascot(x, y) {
  if (!win) return;
  const d = screen.getDisplayNearestPoint({ x: Math.round(x + MASCOT_SIZE.width / 2), y: Math.round(y + MASCOT_SIZE.height / 2) });
  const a = d.workArea;
  const nx = Math.min(Math.max(Math.round(x), a.x - 20), a.x + a.width - MASCOT_SIZE.width + 20);
  const ny = Math.min(Math.max(Math.round(y), a.y - 20), a.y + a.height - MASCOT_SIZE.height + 20);
  win.setBounds({ x: nx, y: ny, ...MASCOT_SIZE });
}

export function saveMascotPosition() {
  if (!win) return;
  const [x, y] = win.getPosition();
  store.set('position', { x, y });
}

/** Muda a animação: 'idle' | 'alert' | 'thinking'. */
export function setMascotState(state) {
  win?.webContents.send('mascot:state', state);
}

export function setMascotPaused(paused) {
  win?.webContents.send('mascot:paused', paused);
}

export function toggleMascot() {
  if (!win) return false;
  if (win.isVisible()) { win.hide(); return false; }
  win.showInactive();
  return true;
}
