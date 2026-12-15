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
  pickTorrent: () => ipcRenderer.invoke('pick-torrent'),
  setMagnetHandler: () => ipcRenderer.invoke('set-magnet-handler'),
  openSiteLogin: (site) => ipcRenderer.invoke('open-site-login', site),
  clearSiteCookies: () => ipcRenderer.invoke('clear-site-cookies'),
  removeBrowserOnlySite: (host) => ipcRenderer.invoke('remove-browser-only-site', host),
  openFolder: (dir) => ipcRenderer.invoke('open-folder', dir),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  installReadyUpdate: () => ipcRenderer.invoke('install-ready-update'),
  installTool: (name) => ipcRenderer.invoke('install-tool', name),
  bootstrapTools: () => ipcRenderer.invoke('bootstrap-tools'),
  quickConvert: (filePath, format) => ipcRenderer.invoke('quick-convert', { filePath, format }),
  prepareBrowserExt: (browserId) => ipcRenderer.invoke('prepare-browser-ext', browserId),
  openBrowserExtPage: (browserId) => ipcRenderer.invoke('open-browser-ext-page', browserId),
  openExtensionFolder: (browserId) => ipcRenderer.invoke('open-extension-folder', browserId),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  submitFeedback: (payload) => ipcRenderer.invoke('submit-feedback', payload),
  onState: (cb) => {
    const listener = (_, payload) => cb(payload);
    ipcRenderer.on('state-update', listener);
    return () => ipcRenderer.removeListener('state-update', listener);
  },
  onOpenAddModal: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-add-modal', listener);
    return () => ipcRenderer.removeListener('open-add-modal', listener);
  },
  onOpenDetailModal: (cb) => {
    const listener = (_, id) => cb(id);
    ipcRenderer.on('open-detail-modal', listener);
    return () => ipcRenderer.removeListener('open-detail-modal', listener);
  },
  onClipboardUrl: (cb) => {
    const listener = (_, url) => cb(url);
    ipcRenderer.on('clipboard-url', listener);
    return () => ipcRenderer.removeListener('clipboard-url', listener);
  },
  onDownloadCompleted: (cb) => {
    const listener = (_, item) => cb(item);
    ipcRenderer.on('download-completed', listener);
    return () => ipcRenderer.removeListener('download-completed', listener);
  }
});
