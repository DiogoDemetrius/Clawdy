// Ponte segura entre a tela do mascote e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clawdy', {
  hover: () => ipcRenderer.send('mascot:hover'),
  click: () => ipcRenderer.send('mascot:click'),
  move: (x, y) => ipcRenderer.send('mascot:move', x, y),
  dragEnd: () => ipcRenderer.send('mascot:drag-end'),
  menu: () => ipcRenderer.send('mascot:menu'),
  onState: (cb) => ipcRenderer.on('mascot:state', (_e, s) => cb(s)),
  onPaused: (cb) => ipcRenderer.on('mascot:paused', (_e, p) => cb(p)),
});
