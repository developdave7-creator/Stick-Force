const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nexusDesktop', {
  setFullscreen: (v) => ipcRenderer.send('win:fullscreen', !!v),
  setSize: (w, h) => ipcRenderer.send('win:size', w | 0, h | 0),
  onBeforeQuit: (cb) => ipcRenderer.on('app:before-quit', () => cb()),
  flushed: () => ipcRenderer.send('app:flushed'),
});
