'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('oer', {
  getState: () => ipcRenderer.invoke('get-state'),
  addDownload: (req) => ipcRenderer.invoke('add-download', req),
  downloadAction: (id, action) => ipcRenderer.invoke('download-action', { id, action }),
  pauseAll: () => ipcRenderer.invoke('pause-all'),
  resumeAll: () => ipcRenderer.invoke('resume-all'),
  clearCompleted: () => ipcRenderer.invoke('clear-completed'),
  updateSettings: (patch) => ipcRenderer.invoke('update-settings', patch),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  installYtDlp: () => ipcRenderer.invoke('install-ytdlp'),
  openExtensionFolder: () => ipcRenderer.invoke('open-extension-folder'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onState: (cb) => {
    const listener = (_, payload) => cb(payload);
    ipcRenderer.on('state-update', listener);
    return () => ipcRenderer.removeListener('state-update', listener);
  },
  onOpenAddModal: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-add-modal', listener);
    return () => ipcRenderer.removeListener('open-add-modal', listener);
  }
});
