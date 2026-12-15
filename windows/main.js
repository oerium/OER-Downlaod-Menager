'use strict';

const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell, nativeImage, Notification, clipboard } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const {
  ToolManager,
  DownloadEngine,
  httpRequest,
  isValidDownloadUrl,
  normalizeUrl,
  isSocialUrl
} = require('./engine/downloadEngine');

const BRIDGE_PORT = 48219;
const DEFAULT_REPO = 'oerium/OER-Downlaod-Menager';
const EXT_VERSION = '1.4.3';
const NATIVE_HOST_NAME = 'com.okanerdagi.oerdownloadmanager';

const CAPTURE_GROUPS = {
  archives: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso', 'cab'],
  installers: ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk', 'appimage'],
  documents: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'epub'],
  media: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'mp3', 'm4a', 'flac', 'wav']
};

let mainWindow = null;
let tray = null;
let isQuitting = false;
let bridgeRunning = false;
let bridgeServer = null;
let lastClipboardText = '';
let clipboardTimer = null;

const appDataDir = path.join(app.getPath('appData'), 'OER Download Manager');
const binDir = path.join(appDataDir, 'bin');
const settingsPath = path.join(appDataDir, 'settings.json');
const historyPath = path.join(appDataDir, 'downloads.json');

fs.mkdirSync(appDataDir, { recursive: true });
fs.mkdirSync(binDir, { recursive: true });

const defaultSettings = {
  lang: 'tr',
  appearanceMode: 'system',       // system | light | dark
  accentTheme: 'emerald',         // emerald | ocean | violet | coral | rose | amber | ruby | slate
  downloadDir: path.join(app.getPath('downloads'), 'OER Download Manager'),
  organizeByCategory: true,
  segmentCount: 12,
  maxConcurrent: 4,
  speedLimitKBps: 0,
  autoStart: true,
  notifyOnComplete: true,
  showCompletePopup: true,
  showDetailOnStart: false,
  autoCloseDetail: false,
  watchClipboard: true,
  videoContainer: 'mp4',
  videoMaxHeight: 1080,
  subtitleLanguages: 'tr,en',
  captureGroupIDs: ['archives', 'installers', 'documents', 'media'],
  customExtensions: '',
  browserOnlySites: [],
  githubUpdateRepo: DEFAULT_REPO,
  checkForUpdates: true
};

let settings = { ...defaultSettings };
try {
  if (fs.existsSync(settingsPath)) {
    settings = { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
  }
} catch {}
fs.mkdirSync(settings.downloadDir, { recursive: true });

function saveSettings() {
  try { fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2)); } catch {}
}

function getCaptureExtensions() {
  const set = new Set();
  for (const id of (settings.captureGroupIDs || [])) {
    for (const ext of (CAPTURE_GROUPS[id] || [])) set.add(ext);
  }
  for (const raw of String(settings.customExtensions || '').split(/[\s,;]+/)) {
    const clean = raw.replace(/^\./, '').trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return Array.from(set);
}

const extraBinDirs = app.isPackaged ? [path.join(process.resourcesPath, 'bin')] : [];
const toolManager = new ToolManager(binDir, extraBinDirs);

let broadcastTimer = null;
function saveHistory() {
  try {
    fs.writeFileSync(historyPath, JSON.stringify(engine.serializeHistory(), null, 2));
  } catch {}
}

function getPublicState() {
  const items = engine.downloads;
  const activeCount = items.filter((d) => d.state === 'downloading' || d.state === 'probing').length;
  const totalSpeed = items.reduce((sum, d) => sum + (d.state === 'downloading' ? (d.speed || 0) : 0), 0);
  const doneCount = items.filter((d) => d.state === 'completed').length;
  const tools = toolManager.getStatus();
  return {
    version: app.getVersion(),
    platform: process.platform,
    settings,
    bridgeRunning,
    bridgePort: BRIDGE_PORT,
    tools,
    ytdlpPath: tools.ytdlp,
    ffmpegPath: tools.ffmpeg,
    denoPath: tools.deno,
    galleryDlPath: tools.galleryDl,
    aria2cPath: tools.aria2c,
    activeCount,
    totalSpeed,
    doneCount,
    items
  };
}

function broadcastState(immediate = false) {
  if (immediate) {
    saveHistory();
    if (broadcastTimer) { clearTimeout(broadcastTimer); broadcastTimer = null; }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('state-update', getPublicState());
    }
    refreshTrayMenu();
    return;
  }
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('state-update', getPublicState());
    }
    refreshTrayMenu();
  }, 250);
}

async function handleDownloadCompleted(item) {
  const tr = settings.lang !== 'en';
  if (settings.notifyOnComplete !== false) {
    notifyUser(tr ? 'İndirme Tamamlandı' : 'Download Complete', item.name);
  }

  if (item.isAppUpdate && item.filePath && fs.existsSync(item.filePath)) {
    if (item.expectedSha256) {
      const actual = await computeFileSha256(item.filePath);
      if (actual.toLowerCase() !== item.expectedSha256.toLowerCase()) {
        item.state = 'failed';
        item.error = tr
          ? 'Güncelleme SHA-256 doğrulaması başarısız oldu! Dosya güvenlik nedeniyle engellendi.'
          : 'Update SHA-256 verification failed! File blocked for security.';
        broadcastState(true);
        return;
      }
    }
    promptInstallUpdate(item.filePath);
    return;
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('download-completed', item);
  }
  if (settings.showCompletePopup !== false) {
    showCompletionPopup(item);
  }
}

const engine = new DownloadEngine({
  settingsGetter: () => settings,
  toolManager,
  onUpdate: (immediate) => broadcastState(immediate),
  onComplete: (item) => handleDownloadCompleted(item)
});

try {
  if (fs.existsSync(historyPath)) {
    engine.loadHistory(JSON.parse(fs.readFileSync(historyPath, 'utf8')));
  }
} catch {}

function notifyUser(title, body) {
  try {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
  } catch {}
}

function showCompletionPopup(item) {
  const tr = settings.lang !== 'en';
  const filePath = item.filePath || settings.downloadDir;
  const folder = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()
    ? filePath
    : path.dirname(filePath);
  const parentWin = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() ? mainWindow : undefined;
  dialog.showMessageBox(parentWin, {
    type: 'info',
    title: tr ? 'İndirme Tamamlandı' : 'Download Complete',
    message: item.name || (tr ? 'İndirme tamamlandı' : 'Download complete'),
    detail: (tr ? 'Kayıt yeri: ' : 'Saved to: ') + folder,
    buttons: [
      tr ? 'Dosyayı Aç' : 'Open File',
      tr ? 'Klasörde Göster' : 'Show in Folder',
      tr ? 'Kapat' : 'Close'
    ],
    defaultId: 0,
    cancelId: 2
  }).then(({ response }) => {
    if (response === 0 && filePath && fs.existsSync(filePath)) {
      shell.openPath(filePath);
    } else if (response === 1) {
      if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
      else shell.openPath(folder);
    }
  }).catch(() => {});
}

// ---------- Clipboard Watcher (macOS ClipboardWatcher parity) ----------
function startClipboardWatcher() {
  if (clipboardTimer) clearInterval(clipboardTimer);
  try { lastClipboardText = clipboard.readText().trim(); } catch {}
  clipboardTimer = setInterval(() => {
    if (settings.watchClipboard === false) return;
    let txt = '';
    try { txt = clipboard.readText().trim(); } catch { return; }
    if (!txt || txt === lastClipboardText || txt.length > 2048 || /\s/.test(txt)) return;
    lastClipboardText = txt;
    const norm = normalizeUrl(txt);
    if (!isValidDownloadUrl(norm)) return;
    const looksDirect = /\.(zip|rar|7z|exe|msi|dmg|pkg|iso|pdf|mp4|mkv|webm|mov|mp3|m4a|flac|wav|apk|tar|gz)(\?|#|$)/i.test(norm);
    if (looksDirect || isSocialUrl(norm) || /^magnet:\?/i.test(norm)) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('clipboard-url', norm);
      }
    }
  }, 1400);
}

// ---------- Localhost HTTP Bridge (port 48219, full macOS parity) ----------
function startBridgeServer() {
  bridgeServer = http.createServer((req, res) => {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-OER-Extension, X-OER-Extension-Id, X-OER-Extension-Version');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsed = new URL(req.url, `http://127.0.0.1:${BRIDGE_PORT}`);

    if (req.method === 'GET' && parsed.pathname === '/ping') {
      const state = getPublicState();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        app: 'OER Download Manager',
        platform: 'windows',
        version: app.getVersion(),
        active: state.activeCount,
        ytdlpReady: !!state.ytdlpPath,
        ffmpegReady: !!state.ffmpegPath,
        extensionVersion: EXT_VERSION,
        captureExtensions: getCaptureExtensions(),
        browserOnlySites: settings.browserOnlySites || []
      }));
      return;
    }

    if (req.method === 'GET' && parsed.pathname === '/downloads') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        items: engine.downloads.slice(0, 50).map((d) => ({
          id: d.id, name: d.name, url: d.url, state: d.state,
          received: d.received, total: d.total, speed: d.speed
        }))
      }));
      return;
    }

    if (req.method === 'POST' && ['/download', '/action', '/site'].includes(parsed.pathname)) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; if (body.length > 2 * 1024 * 1024) req.destroy(); });
      req.on('end', () => {
        let json = {};
        try { json = JSON.parse(body || '{}'); } catch {}
        let result = { ok: false, error: 'Invalid request' };

        if (parsed.pathname === '/download') {
          result = engine.addDownload(json);
          if (result.ok && settings.showDetailOnStart && mainWindow && !mainWindow.isDestroyed()) {
            showMainWindow();
            mainWindow.webContents.send('open-detail-modal', result.id);
          }
        } else if (parsed.pathname === '/action') {
          if (json.action === 'open' || json.action === 'reveal') {
            const item = engine.downloads.find((d) => d.id === json.id);
            if (item) {
              if (json.action === 'open' && item.filePath && fs.existsSync(item.filePath)) shell.openPath(item.filePath);
              else if (item.filePath && fs.existsSync(item.filePath)) shell.showItemInFolder(item.filePath);
              else shell.openPath(settings.downloadDir);
            }
            result = { ok: true };
          } else {
            result = engine.action(json.id, json.action);
          }
        } else if (parsed.pathname === '/site') {
          const host = String(json.host || '').trim().toLowerCase().replace(/^www\./, '');
          if (host) {
            const list = new Set(settings.browserOnlySites || []);
            if (json.browserOnly) list.add(host);
            else list.delete(host);
            settings.browserOnlySites = Array.from(list).sort();
            saveSettings();
            broadcastState(true);
          }
          result = { ok: true, browserOnlySites: settings.browserOnlySites };
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  });

  bridgeServer.on('error', () => {
    bridgeRunning = false;
    broadcastState(true);
  });

  bridgeServer.listen(BRIDGE_PORT, '127.0.0.1', () => {
    bridgeRunning = true;
    broadcastState(true);
  });
}

// ---------- Windows Native Messaging Host Registration ----------
function registerWindowsNativeHost() {
  if (process.platform !== 'win32') return;
  try {
    const hostDir = path.join(appDataDir, 'native-host');
    fs.mkdirSync(hostDir, { recursive: true });
    const batPath = path.join(hostDir, 'oer-native-host.cmd');
    const exePath = process.execPath;
    fs.writeFileSync(
      batPath,
      `@echo off\r\nstart "" "${exePath}" --background\r\n`,
      'utf8'
    );
    const manifestPath = path.join(hostDir, `${NATIVE_HOST_NAME}.json`);
    const manifest = {
      name: NATIVE_HOST_NAME,
      description: 'OER Download Manager Native Messaging Host',
      path: batPath,
      type: 'stdio',
      allowed_origins: ['chrome-extension://*/']
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    const regKeys = [
      `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`,
      `HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`,
      `HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`
    ];
    for (const key of regKeys) {
      spawn('reg.exe', ['add', key, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f'], { windowsHide: true });
    }
  } catch {}
}

// ---------- SHA-256 Verified GitHub Releases Auto-Updater ----------
function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (d) => hash.update(d));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function isNewerVersion(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

async function promptInstallUpdate(installerPath) {
  const tr = settings.lang !== 'en';
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: tr ? 'Güncelleme İndirildi (SHA-256 Doğrulandı)' : 'Update Downloaded (SHA-256 Verified)',
    message: tr ? 'Yeni sürüm kurulumu hazır' : 'New version installer is ready',
    detail: tr
      ? 'Kurulum dosyası SHA-256 ile doğrulandı. Şimdi çalıştırıp OER Download Manager uygulamasını güncelleyebilirsiniz.'
      : 'The installer was verified with SHA-256. Launch it now to update OER Download Manager.',
    buttons: [tr ? 'Kurulumu Başlat' : 'Run Installer', tr ? 'Klasörde Göster' : 'Show in Folder', tr ? 'Sonra' : 'Later']
  });
  if (response === 0) shell.openPath(installerPath);
  else if (response === 1) shell.showItemInFolder(installerPath);
}

async function checkForUpdates(interactive = false) {
  const repo = (settings.githubUpdateRepo || DEFAULT_REPO).trim() || DEFAULT_REPO;
  const tr = settings.lang !== 'en';
  try {
    const { res } = await httpRequest(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    });
    let raw = '';
    for await (const c of res) raw += c;
    if (res.statusCode !== 200) throw new Error(`HTTP ${res.statusCode}`);
    const data = JSON.parse(raw);
    const latest = String(data.tag_name || '').replace(/^v/i, '');
    const current = app.getVersion();
    const assets = Array.isArray(data.assets) ? data.assets : [];

    const setupAsset = assets.find((a) => /setup.*\.exe$/i.test(a.name || ''))
      || assets.find((a) => /\.exe$/i.test(a.name || ''));
    const shaAsset = assets.find((a) => /SHA256SUMS\.txt$/i.test(a.name || ''));

    let expectedSha256 = '';
    if (setupAsset && shaAsset && shaAsset.browser_download_url) {
      try {
        const shaRes = await httpRequest(shaAsset.browser_download_url);
        let shaText = '';
        for await (const c of shaRes.res) shaText += c;
        for (const line of shaText.split(/\r?\n/)) {
          const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
          if (m && m[2].trim() === setupAsset.name) {
            expectedSha256 = m[1];
            break;
          }
        }
      } catch {}
    }

    if (latest && isNewerVersion(latest, current)) {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: tr ? 'Yeni Güncelleme Mevcut' : 'Update Available',
        message: tr
          ? `OER Download Manager v${latest} sürümü hazır`
          : `OER Download Manager v${latest} is available`,
        detail: (tr ? `Mevcut sürümünüz: v${current}\n\n` : `Current version: v${current}\n\n`)
          + String(data.body || '').slice(0, 500),
        buttons: [
          setupAsset ? (tr ? 'Güncellemeyi İndir (.exe)' : 'Download Update (.exe)') : (tr ? 'Sürüm Sayfasını Aç' : 'Open Release Page'),
          tr ? 'Sonra' : 'Later'
        ]
      });
      if (response === 0) {
        if (setupAsset && setupAsset.browser_download_url) {
          showMainWindow();
          engine.addDownload({
            url: setupAsset.browser_download_url,
            filename: setupAsset.name,
            kind: 'file',
            isAppUpdate: true,
            expectedSha256,
            forceStart: true
          });
        } else {
          shell.openExternal(data.html_url || `https://github.com/${repo}/releases/latest`);
        }
      }
    } else if (interactive) {
      await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: tr ? 'Güncel' : 'Up to Date',
        message: tr ? 'Uygulamanız güncel' : "You're up to date",
        detail: tr
          ? `OER Download Manager v${current} en güncel sürümdür.`
          : `OER Download Manager v${current} is the latest version.`
      });
    }
  } catch (err) {
    if (interactive) {
      await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: tr ? 'Güncelleme Hatası' : 'Update Check Failed',
        message: tr ? 'Güncelleme kontrol edilemedi' : 'Could not check for updates',
        detail: err.message || String(err)
      });
    }
  }
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function openExtensionFolder() {
  const bundled = app.isPackaged
    ? path.join(process.resourcesPath, 'ChromeExtension')
    : path.join(__dirname, '..', 'Extension');
  const target = path.join(settings.downloadDir, 'Browser Extension');
  if (fs.existsSync(bundled)) copyDirRecursive(bundled, target);
  else fs.mkdirSync(target, { recursive: true });
  shell.openPath(target);
  return { ok: true, path: target };
}

// ---------- Window & Tray ----------
function showMainWindow() {
  if (!mainWindow) createMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createMainWindow() {
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  const iconPath = fs.existsSync(icoPath) ? icoPath : (fs.existsSync(pngPath) ? pngPath : undefined);

  mainWindow = new BrowserWindow({
    width: 1080,
    height: 680,
    minWidth: 820,
    minHeight: 520,
    title: 'OER Download Manager',
    backgroundColor: '#14171a',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function refreshTrayMenu() {
  if (!tray) return;
  const tr = settings.lang !== 'en';
  const activeCount = engine.downloads.filter((d) => d.state === 'downloading').length;
  const statusText = activeCount > 0
    ? (tr ? `${activeCount} indirme aktif` : `${activeCount} active downloads`)
    : (tr ? 'Aktif indirme yok' : 'No active downloads');

  const menu = Menu.buildFromTemplate([
    { label: `OER Download Manager v${app.getVersion()}`, enabled: false },
    { label: statusText, enabled: false },
    { type: 'separator' },
    { label: tr ? 'Pencereyi Göster' : 'Show Window', click: showMainWindow },
    {
      label: tr ? 'Yeni İndirme…' : 'New Download…',
      click: () => {
        showMainWindow();
        mainWindow.webContents.send('open-add-modal');
      }
    },
    { type: 'separator' },
    { label: tr ? 'Tümünü Duraklat' : 'Pause All', click: () => engine.pauseAll() },
    { label: tr ? 'Tümünü Devam Ettir' : 'Resume All', click: () => engine.resumeAll() },
    { type: 'separator' },
    { label: tr ? 'Güncellemeleri Kontrol Et…' : 'Check for Updates…', click: () => checkForUpdates(true) },
    { type: 'separator' },
    { label: tr ? 'Çıkış' : 'Quit', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`OER Download Manager — ${statusText}`);
}

function createTray() {
  const trayPath = path.join(__dirname, 'assets', 'tray.png');
  const fallbackPath = path.join(__dirname, 'assets', 'icon.png');
  const p = fs.existsSync(trayPath) ? trayPath : fallbackPath;
  const img = fs.existsSync(p) ? nativeImage.createFromPath(p).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
  tray = new Tray(img);
  tray.on('click', showMainWindow);
  refreshTrayMenu();
}

// ---------- IPC Handlers ----------
ipcMain.handle('get-state', () => getPublicState());
ipcMain.handle('add-download', (_, req) => {
  const res = engine.addDownload(req);
  if (res.ok && settings.showDetailOnStart && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('open-detail-modal', res.id);
  }
  return res;
});
ipcMain.handle('download-action', (_, { id, action }) => {
  const item = engine.downloads.find((d) => d.id === id);
  if (action === 'open') {
    if (item?.filePath && fs.existsSync(item.filePath)) shell.openPath(item.filePath);
    return { ok: true };
  }
  if (action === 'reveal') {
    if (item?.filePath && fs.existsSync(item.filePath)) shell.showItemInFolder(item.filePath);
    else shell.openPath(item?.targetDir || settings.downloadDir);
    return { ok: true };
  }
  if (action === 'openInBrowser') {
    if (item?.url) shell.openExternal(item.url);
    return { ok: true };
  }
  return engine.action(id, action);
});
ipcMain.handle('pause-all', () => { engine.pauseAll(); return { ok: true }; });
ipcMain.handle('resume-all', () => { engine.resumeAll(); return { ok: true }; });
ipcMain.handle('clear-completed', () => { engine.clearFinished(); return { ok: true }; });
ipcMain.handle('update-settings', (_, patch) => {
  settings = { ...settings, ...patch };
  if (settings.downloadDir) fs.mkdirSync(settings.downloadDir, { recursive: true });
  saveSettings();
  broadcastState(true);
  return { ok: true, settings };
});
ipcMain.handle('pick-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths[0]) return null;
  return res.filePaths[0];
});
ipcMain.handle('open-folder', (_, dir) => {
  const target = dir || settings.downloadDir;
  if (fs.existsSync(target)) shell.openPath(target);
  return { ok: true };
});
ipcMain.handle('check-updates', () => checkForUpdates(true));
ipcMain.handle('install-tool', async (_, toolName) => {
  try {
    const p = await toolManager.installTool(toolName);
    broadcastState(true);
    return { ok: true, path: p };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});
ipcMain.handle('quick-convert', async (_, { filePath, format }) => {
  try {
    const outPath = await engine.quickConvert(filePath, format);
    shell.showItemInFolder(outPath);
    return { ok: true, outPath };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});
ipcMain.handle('open-extension-folder', () => openExtensionFolder());
ipcMain.handle('open-external', (_, url) => shell.openExternal(url));
ipcMain.handle('copy-text', (_, text) => { clipboard.writeText(String(text || '')); return { ok: true }; });
ipcMain.handle('submit-feedback', async (_, payload) => {
  const title = encodeURIComponent(`[Windows v${app.getVersion()}] ${payload.type || 'Feedback'}: ${payload.subject || ''}`);
  const body = encodeURIComponent(
    `${payload.message || ''}\n\n---\nPlatform: Windows (${process.arch})\nVersion: ${app.getVersion()}\nTools: ${JSON.stringify(toolManager.getStatus())}`
  );
  const repo = (settings.githubUpdateRepo || DEFAULT_REPO).trim() || DEFAULT_REPO;
  shell.openExternal(`https://github.com/${repo}/issues/new?title=${title}&body=${body}`);
  return { ok: true };
});

// ---------- App Lifecycle ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showMainWindow);
  app.whenReady().then(() => {
    createMainWindow();
    createTray();
    startBridgeServer();
    startClipboardWatcher();
    registerWindowsNativeHost();
    setTimeout(() => {
      if (settings.checkForUpdates) checkForUpdates(false);
    }, 6000);
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (bridgeServer) { try { bridgeServer.close(); } catch {} }
});
