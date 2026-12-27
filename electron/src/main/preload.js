const { contextBridge, ipcRenderer } = require('electron');

const listen = (channel) => (callback) => ipcRenderer.on(channel, (_event, ...values) => callback(...values));

contextBridge.exposeInMainWorld('versed', {
  list: () => ipcRenderer.invoke('list'),
  importVideo: () => ipcRenderer.invoke('import'),
  rename: (id, title) => ipcRenderer.invoke('rename', id, title),
  showRowMenu: (id) => ipcRenderer.send('row-menu', id),
  waveform: (id, count) => ipcRenderer.invoke('waveform', id, count),
  convert: (id) => ipcRenderer.invoke('convert', id),
  onLibrary: listen('library'),
  onStartRename: listen('start-rename'),
  onStylesChanged: listen('styles-changed'),
  onInterfaceChanged: listen('interface-changed'),
});
