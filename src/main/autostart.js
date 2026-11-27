// "Iniciar com o sistema".
// - Windows: registro de inicialização do usuário (API do Electron).
// - Linux: arquivo .desktop em ~/.config/autostart (padrão freedesktop).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { IS_WIN, IS_LINUX } from './constants.js';

const DESKTOP_FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'autostart', 'clawdy.desktop');

/** Comando que abre o app (em desenvolvimento, o Electron precisa do caminho do projeto). */
function launchCommand() {
  if (process.env.APPIMAGE) return { exe: process.env.APPIMAGE, args: [] };
  if (app.isPackaged) return { exe: process.execPath, args: [] };
  return { exe: process.execPath, args: [app.getAppPath()] };
}

export function setAutostart(enabled) {
  const { exe, args } = launchCommand();
  if (IS_WIN) {
    app.setLoginItemSettings({ openAtLogin: enabled, path: exe, args });
  } else if (IS_LINUX) {
    if (enabled) {
      const q = (s) => (/\s/.test(s) ? `"${s}"` : s);
      fs.mkdirSync(path.dirname(DESKTOP_FILE), { recursive: true });
      fs.writeFileSync(DESKTOP_FILE, [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Clawdy',
        'Comment=Mascote que avisa e-mails e dá dicas do Claude',
        `Exec=${[exe, ...args].map(q).join(' ')}`,
        'X-GNOME-Autostart-enabled=true',
        'X-GNOME-Autostart-Delay=5',
        'Terminal=false',
        '',
      ].join('\n'));
    } else {
      fs.rmSync(DESKTOP_FILE, { force: true });
    }
  }
}

export function isAutostartEnabled() {
  if (IS_WIN) return app.getLoginItemSettings({ path: launchCommand().exe, args: launchCommand().args }).openAtLogin;
  if (IS_LINUX) return fs.existsSync(DESKTOP_FILE);
  return false;
}
