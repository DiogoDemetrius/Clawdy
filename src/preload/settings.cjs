// Ponte segura entre a tela de configurações e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsApi', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (partial) => ipcRenderer.invoke('settings:set', partial),
  importClient: () => ipcRenderer.invoke('gmail:import-client'),
  connectGmail: () => ipcRenderer.invoke('gmail:connect'),
  disconnectGmail: () => ipcRenderer.invoke('gmail:disconnect'),
  checkNow: () => ipcRenderer.invoke('gmail:check-now'),
  claudeStatus: () => ipcRenderer.invoke('claude:status'),
  chooseClaude: () => ipcRenderer.invoke('claude:choose'),
  autoClaude: () => ipcRenderer.invoke('claude:auto'),
  onChanged: (cb) => {
    ipcRenderer.on('settings:changed', () => cb());
    ipcRenderer.on('usage:changed', () => cb());
  },
});
