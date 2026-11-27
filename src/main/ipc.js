// Canais de comunicação entre as telas (renderer) e o processo principal.
import fs from 'node:fs/promises';
import { ipcMain, dialog, app, BrowserWindow } from 'electron';
import { getSettings, setSettings, getMonthUsage, store } from './store.js';
import * as ctl from './controller.js';
import { moveMascot, saveMascotPosition } from './windows/mascotWindow.js';
import { positionBubble, resizeBubble } from './windows/bubbleWindow.js';
import { buildMenu, refreshTray } from './tray.js';
import { registerToggleShortcut } from './shortcuts.js';
import { setAutostart, isAutostartEnabled } from './autostart.js';
import { restartPoller } from './gmail/poller.js';
import { importClientSecret, hasClientSecret, connect, disconnect, isConnected } from './gmail/auth.js';
import { claudeStatus } from './tips/claudeCli.js';
import { IS_WIN } from './constants.js';

export function registerIpc() {
  // ---------- Mascote ----------
  ipcMain.on('mascot:hover', () => { ctl.snapshotActiveWindow(); });
  ipcMain.on('mascot:click', () => { ctl.handleMascotClick(); });
  ipcMain.on('mascot:move', (_e, x, y) => { moveMascot(x, y); positionBubble(); });
  ipcMain.on('mascot:drag-end', () => saveMascotPosition());
  ipcMain.on('mascot:menu', (e) => buildMenu().popup({ window: BrowserWindow.fromWebContents(e.sender) }));

  // ---------- Balão ----------
  ipcMain.on('bubble:resize', (_e, h) => resizeBubble(h));
  ipcMain.on('bubble:action', (_e, id, data) => { ctl.handleBubbleAction(id, data); });
  ipcMain.on('bubble:hide', () => ctl.onBubbleHidden());

  // ---------- Configurações ----------
  ipcMain.handle('settings:get', () => ({
    settings: getSettings(),
    gmail: { connected: isConnected(), email: store.get('gmail.email'), hasClient: hasClientSecret() },
    usage: getMonthUsage(),
    autostart: isAutostartEnabled(),
    version: app.getVersion(),
    platform: process.platform,
  }));

  ipcMain.handle('settings:set', (_e, partial) => {
    const before = getSettings();
    const clean = {};
    if ('intervalMin' in partial) clean.intervalMin = Math.min(60, Math.max(1, Math.round(Number(partial.intervalMin) || 1)));
    if ('capture' in partial) clean.capture = !!partial.capture;
    if ('claudePath' in partial) clean.claudePath = String(partial.claudePath || '');

    if ('shortcut' in partial && partial.shortcut !== before.shortcut) {
      const ok = registerToggleShortcut(partial.shortcut, ctl.toggleMascotAndBubble);
      if (!ok) {
        registerToggleShortcut(before.shortcut, ctl.toggleMascotAndBubble);
        return { ok: false, error: 'Atalho inválido ou já usado por outro programa.' };
      }
      clean.shortcut = partial.shortcut;
    }
    setSettings(clean);

    if ('tipMode' in partial) ctl.setTipMode(partial.tipMode);
    if ('notificationsPaused' in partial) ctl.setPaused(!!partial.notificationsPaused);
    if ('autostart' in partial) { setSettings({ autostart: !!partial.autostart }); setAutostart(!!partial.autostart); }
    if (clean.intervalMin && clean.intervalMin !== before.intervalMin) restartPoller();
    refreshTray();
    return { ok: true };
  });

  ipcMain.handle('gmail:import-client', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Escolha o client_secret.json baixado do Google Cloud',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    try {
      importClientSecret(await fs.readFile(r.filePaths[0], 'utf8'));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('gmail:connect', async () => {
    try {
      const email = await connect();
      ctl.resetAuthError();
      restartPoller();
      return { ok: true, email };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('gmail:disconnect', () => { disconnect(); return { ok: true }; });

  ipcMain.handle('gmail:check-now', () => ctl.checkMailNow());

  // ---------- Claude Code ----------
  ipcMain.handle('claude:status', () => claudeStatus());

  ipcMain.handle('claude:choose', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Onde está o executável do Claude Code?',
      filters: IS_WIN ? [{ name: 'Executável', extensions: ['exe', 'cmd'] }] : [],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return claudeStatus();
    setSettings({ claudePath: r.filePaths[0] });
    return claudeStatus();
  });

  ipcMain.handle('claude:auto', () => {
    setSettings({ claudePath: '' });
    return claudeStatus();
  });
}
