// Ponto de entrada do Clawdy (processo principal do Electron).
import { app } from 'electron';
import { IS_LINUX, IS_WIN } from './constants.js';
import { store, getSettings } from './store.js';
import { createMascotWindow, setMascotPaused } from './windows/mascotWindow.js';
import { createBubbleWindow } from './windows/bubbleWindow.js';
import { openSettings } from './windows/settingsWindow.js';
import { createTray } from './tray.js';
import { registerToggleShortcut, unregisterAll } from './shortcuts.js';
import { setAutostart, isAutostartEnabled } from './autostart.js';
import { startPoller, stopPoller } from './gmail/poller.js';
import { registerIpc } from './ipc.js';
import * as ctl from './controller.js';

// No Linux, janelas transparentes precisam deste ajuste do Chromium.
if (IS_LINUX) app.commandLine.appendSwitch('enable-transparent-visuals');
if (IS_WIN) app.setAppUserModelId('com.clawdy.app');

// Só uma instância: abrir de novo apenas mostra o mascote.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!ctl.isMascotVisible()) ctl.toggleMascotAndBubble();
    openSettings();
  });

  app.whenReady().then(async () => {
    // No Linux, um pequeno atraso evita janelas transparentes com fundo preto.
    if (IS_LINUX) await new Promise((r) => setTimeout(r, 400));

    registerIpc();
    createMascotWindow();
    createBubbleWindow();

    createTray({
      toggleMascot: ctl.toggleMascotAndBubble,
      isMascotVisible: ctl.isMascotVisible,
      setPaused: ctl.setPaused,
      checkMail: ctl.checkMailNow,
      setMode: ctl.setTipMode,
      openSettings,
      quit: () => app.quit(),
    });

    const s = getSettings();
    if (!registerToggleShortcut(s.shortcut, ctl.toggleMascotAndBubble)) {
      console.warn('[clawdy] Não foi possível registrar o atalho', s.shortcut);
    }
    // Mantém o "iniciar com o sistema" em sincronia com a configuração.
    if (s.autostart !== isAutostartEnabled()) setAutostart(s.autostart);

    setTimeout(() => setMascotPaused(s.notificationsPaused), 1000);

    startPoller({ onMail: ctl.notifyMail, onError: ctl.notifyMailError });

    // Primeira execução: balão de boas-vindas.
    if (!store.get('welcomed')) {
      store.set('welcomed', true);
      setTimeout(ctl.welcome, 1500);
    }
  });

  // O app vive na bandeja: fechar janelas não encerra.
  app.on('window-all-closed', () => {});
  app.on('will-quit', () => { unregisterAll(); stopPoller(); });
}
