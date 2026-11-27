// Janela de configurações (janela normal, com borda).
import path from 'node:path';
import { BrowserWindow, shell } from 'electron';
import { PRELOAD_DIR, RENDERER_DIR, ASSETS_DIR } from '../constants.js';

let win = null;

export function openSettings() {
  if (win) { win.show(); win.focus(); return win; }
  win = new BrowserWindow({
    width: 560,
    height: 760,
    minWidth: 480,
    minHeight: 500,
    title: 'Clawdy — Configurações',
    icon: path.join(ASSETS_DIR, 'icon.png'),
    backgroundColor: '#FBF5F0',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(PRELOAD_DIR, 'settings.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.setMenu(null);
  win.loadFile(path.join(RENDERER_DIR, 'settings', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // Links externos abrem no navegador padrão.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
  return win;
}

/** Avisa a tela de configurações (se aberta) que algo mudou. */
export function notifySettings(channel, data) {
  win?.webContents.send(channel, data);
}
