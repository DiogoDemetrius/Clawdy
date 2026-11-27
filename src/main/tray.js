// Ícone e menu na bandeja do sistema.
import path from 'node:path';
import { Tray, Menu, nativeImage } from 'electron';
import { ASSETS_DIR, IS_WIN } from './constants.js';
import { getSettings } from './store.js';

let tray = null;
let actions = {};

/**
 * actions: { toggleMascot, setPaused(bool), checkMail, setMode('A'|'B'), openSettings, quit, isMascotVisible() }
 */
export function createTray(a) {
  actions = a;
  const icon = nativeImage.createFromPath(path.join(ASSETS_DIR, 'tray.png'));
  tray = new Tray(icon.resize({ width: IS_WIN ? 16 : 22, height: IS_WIN ? 16 : 22 }));
  tray.setToolTip('Clawdy');
  tray.on('click', () => actions.toggleMascot()); // no Windows, clique simples mostra/esconde
  refreshTray();
  return tray;
}

export function buildMenu() {
  const s = getSettings();
  const shortcut = (s.shortcut || '').replace('CommandOrControl', 'Ctrl');
  return Menu.buildFromTemplate([
    { label: 'Clawdy', enabled: false },
    { type: 'separator' },
    {
      label: actions.isMascotVisible?.() ? `Esconder mascote (${shortcut})` : `Mostrar mascote (${shortcut})`,
      click: () => actions.toggleMascot(),
    },
    {
      label: 'Pausar notificações',
      type: 'checkbox',
      checked: !!s.notificationsPaused,
      click: (item) => actions.setPaused(item.checked),
    },
    { label: 'Verificar e-mails agora', click: () => actions.checkMail() },
    {
      label: 'Modo da dica',
      submenu: [
        { label: 'A: Dica no balão (Claude Code)', type: 'radio', checked: s.tipMode === 'A', click: () => actions.setMode('A') },
        { label: 'B: Só montar o prompt (zero consumo)', type: 'radio', checked: s.tipMode === 'B', click: () => actions.setMode('B') },
      ],
    },
    { label: 'Configurações…', click: () => actions.openSettings() },
    { type: 'separator' },
    { label: 'Sair', click: () => actions.quit() },
  ]);
}

/** Recria o menu (estado dos checkboxes/rádios mudou). */
export function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(buildMenu());
  tray.setToolTip(getSettings().notificationsPaused ? 'Clawdy (notificações pausadas)' : 'Clawdy');
}
