// Ponte segura entre o balão e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bubble', {
  resize: (h) => ipcRenderer.send('bubble:resize', h),
  action: (id, data) => ipcRenderer.send('bubble:action', id, data),
  hide: () => ipcRenderer.send('bubble:hide'),
  onShow: (cb) => ipcRenderer.on('bubble:show', (_e, p) => cb(p)),
  onPlace: (cb) => ipcRenderer.on('bubble:place', (_e, p) => cb(p)),
});
