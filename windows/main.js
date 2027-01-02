'use strict';

const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell, nativeImage, Notification, clipboard, screen, session } = require('electron');
const updateWorker = require('./update-worker.cjs');

const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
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

const BROWSER_DEFS = [
  {
    id: 'chrome',
    name: 'Google Chrome',
    extensionsUrl: 'chrome://extensions',
    isChromium: true,
    exeCandidates: [
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ]
  },
  {
    id: 'edge',
    name: 'Microsoft Edge',
    extensionsUrl: 'edge://extensions',
    isChromium: true,
    exeCandidates: [
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    ]
  },
  {
    id: 'brave',
    name: 'Brave',
    extensionsUrl: 'brave://extensions',
    isChromium: true,
    exeCandidates: [
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
    ]
  },
  {
    id: 'opera',
    name: 'Opera',
    extensionsUrl: 'opera://extensions',
    isChromium: true,
    exeCandidates: [
      path.join(process.env['LOCALAPPDATA'] || '', 'Programs', 'Opera', 'opera.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'Programs', 'Opera GX', 'opera.exe'),
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Opera', 'opera.exe')
    ]
  },
  {
    id: 'firefox',
    name: 'Firefox',
    extensionsUrl: 'about:debugging#/runtime/this-firefox',
    isChromium: false,
    exeCandidates: [
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Mozilla Firefox', 'firefox.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Mozilla Firefox', 'firefox.exe')
    ]
  }
];

let mainWindow = null;
let tray = null;
let isQuitting = false;
let bridgeRunning = false;
let bridgeServer = null;
let lastClipboardText = '';
let clipboardTimer = null;
let updateCheckTimer = null;

// Live browser extension connection tracking (macOS ServerController parity)
const extensionConnections = {};
const extensionVersions = {};

// Live background tool bootstrap state
let bootstrapState = {
  active: false,
  currentTool: '',
  progress: 0,
  doneCount: 0,
  totalCount: 0,
  error: ''
};

// Seamless background auto-update state
let updateState = {
  status: 'idle', // idle | checking | downloading | ready | upToDate | error
  latestVersion: '',
  notes: '',
  installerPath: '',
  releaseUrl: '',
  progress: 0,
  error: ''
};

const appDataDir = path.join(app.getPath('appData'), 'OER Download Manager');
const binDir = path.join(appDataDir, 'bin');
const updatesDir = path.join(appDataDir, 'updates');
const settingsPath = path.join(appDataDir, 'settings.json');
const historyPath = path.join(appDataDir, 'downloads.json');
const siteCookiesPath = path.join(appDataDir, 'site-cookies.json');

fs.mkdirSync(appDataDir, { recursive: true });
fs.mkdirSync(binDir, { recursive: true });
fs.mkdirSync(updatesDir, { recursive: true });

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
  openAtLogin: true,
  minimizeToTray: true,
  notifyOnComplete: true,
  showCompletePopup: true,
  showDetailOnStart: true, // #22: macOS ile aynı varsayılan
  autoCloseDetail: false,
  watchClipboard: true,
  videoContainer: 'mp4',
  videoMaxHeight: 1080,
  subtitleLanguages: 'tr,en',
  captureGroupIDs: ['archives', 'installers', 'documents', 'media'],
  customExtensions: '',
  browserOnlySites: [],
  githubUpdateRepo: DEFAULT_REPO,
  checkForUpdates: true,
  autoUpdateApp: true,
  autoUpdateYtDlp: true,
  onboardingDone: false
};

let savedSiteCookies = { cookies: [], domains: [], savedAt: 0 };
try {
  if (fs.existsSync(siteCookiesPath)) {
    const parsed = JSON.parse(fs.readFileSync(siteCookiesPath, 'utf8'));
    if (Array.isArray(parsed.cookies)) savedSiteCookies = parsed;
  }
} catch {}

function persistSiteCookies(cookies) {
  const domains = Array.from(new Set(cookies.map((c) => String(c.domain || '').replace(/^\./, '')).filter(Boolean))).sort();
  savedSiteCookies = { cookies, domains, savedAt: Date.now() };
  try { fs.writeFileSync(siteCookiesPath, JSON.stringify(savedSiteCookies, null, 2)); } catch {}
  broadcastState(true);
}

function applyLoginItemSetting() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  try {
    const opts = { openAtLogin: settings.openAtLogin !== false };
    if (process.env.PORTABLE_EXECUTABLE_FILE) opts.path = process.env.PORTABLE_EXECUTABLE_FILE; // taşınabilir sürümde gerçek exe yolu
    app.setLoginItemSettings(opts);
  } catch {}
}

function resolveUpdateRepo(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean.toLowerCase() === 'okanerdagi/oer-download-manager') {
    return DEFAULT_REPO;
  }
  return clean;
}

let settings = { ...defaultSettings };
try {
  if (fs.existsSync(settingsPath)) {
    settings = { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
    const fixedRepo = resolveUpdateRepo(settings.githubUpdateRepo);
    if (settings.githubUpdateRepo !== fixedRepo) {
      settings.githubUpdateRepo = fixedRepo;
      try { fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2)); } catch {}
    }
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

// ---------- Browser Integration (macOS BrowserIntegration.swift parity) ----------
function getBundledExtensionDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'ChromeExtension')
    : path.join(__dirname, '..', 'Extension');
}

function getPluginsRoot() {
  return path.join(settings.downloadDir, 'Browser Plugins');
}

function getBrowserPluginDir(browserId) {
  const def = BROWSER_DEFS.find((b) => b.id === browserId);
  const folderName = def ? def.name : 'Chrome';
  return path.join(getPluginsRoot(), folderName);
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

function readManifestVersion(dir) {
  try {
    const p = path.join(dir, 'manifest.json');
    if (!fs.existsSync(p)) return '';
    return JSON.parse(fs.readFileSync(p, 'utf8')).version || '';
  } catch {
    return '';
  }
}

function prepareBrowserFiles(browserId) {
  const bundled = getBundledExtensionDir();
  const target = getBrowserPluginDir(browserId);
  if (fs.existsSync(bundled)) {
    const stage = target + '.stage-' + crypto.randomUUID();
    const backup = stage + '.previous';
    try {
      copyDirRecursive(bundled, stage);
      if (!readManifestVersion(stage) || readManifestVersion(stage) !== readManifestVersion(bundled)) throw new Error('Invalid extension');
      if (fs.existsSync(target)) fs.renameSync(target,backup);
      try { fs.renameSync(stage,target); }
      catch (e) { if (fs.existsSync(backup)) fs.renameSync(backup,target); throw e; }
      fs.rmSync(backup,{recursive:true,force:true});
    } finally { fs.rmSync(stage,{recursive:true,force:true}); }
  } else {
    throw new Error('Missing bundled extension');
  }
  const def = BROWSER_DEFS.find((b) => b.id === browserId);
  try {
    fs.writeFileSync(
      path.join(target, 'README.txt'),
      `OER Download Manager — ${def ? def.name : browserId} Extension\r\n\r\n1. Open ${def ? def.extensionsUrl : 'chrome://extensions'}\r\n2. Turn on Developer mode\r\n3. Click "Load unpacked" and select this folder.\r\n`,
      'utf8'
    );
  } catch {}
  return target;
}

function refreshOutdatedPluginFolders() {
  const bundledVer = readManifestVersion(getBundledExtensionDir()) || EXT_VERSION;
  for (const b of BROWSER_DEFS) {
    const dir = getBrowserPluginDir(b.id);
    const curVer = readManifestVersion(dir);
    if (curVer && curVer !== bundledVer) {
      try { prepareBrowserFiles(b.id); } catch (e) { console.warn('Extension update failed',b.id,e.message); }
    }
  }
}

function getBrowsersStatus() {
  const bundledVer = readManifestVersion(getBundledExtensionDir()) || EXT_VERSION;
  const now = Date.now();
  return BROWSER_DEFS.map((b) => {
    const exePath = b.exeCandidates.find((p) => p && fs.existsSync(p)) || '';
    const pluginDir = getBrowserPluginDir(b.id);
    const preparedVer = readManifestVersion(pluginDir);
    const lastSeen = extensionConnections[b.id] || 0;
    const connected = lastSeen > 0 && (now - lastSeen) < 120000;
    const extVer = extensionVersions[b.id] || '';
    return {
      id: b.id,
      name: b.name,
      extensionsUrl: b.extensionsUrl,
      isChromium: b.isChromium,
      installed: !!exePath,
      exePath,
      pluginDir,
      prepared: !!preparedVer,
      upToDate: preparedVer === bundledVer,
      bundledVersion: bundledVer,
      connected,
      extensionVersion: extVer,
      outdated: connected && !!extVer && extVer !== bundledVer
    };
  });
}

function openBrowserExtensionsPage(browserId) {
  const def = BROWSER_DEFS.find((b) => b.id === browserId);
  if (!def) return { ok: false, error: 'Unknown browser' };
  const exePath = def.exeCandidates.find((p) => p && fs.existsSync(p));
  if (exePath) {
    try {
      const child = spawn(exePath, [def.extensionsUrl], { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
      return { ok: true, opened: true };
    } catch {}
  }
  clipboard.writeText(def.extensionsUrl);
  return { ok: true, opened: false, copiedUrl: def.extensionsUrl };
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
    bootstrap: bootstrapState,
    update: updateState,
    browsers: getBrowsersStatus(),
    ytdlpPath: tools.ytdlp,
    ffmpegPath: tools.ffmpeg,
    denoPath: tools.deno,
    galleryDlPath: tools.galleryDl,
    aria2cPath: tools.aria2c,
    siteLogin: {
      count: (savedSiteCookies.cookies || []).length,
      domains: savedSiteCookies.domains || [],
      savedAt: savedSiteCookies.savedAt || 0
    },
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

// ---------- Automatic Background Tool Bootstrapper (yt-dlp + ffmpeg + deno + gallery-dl) ----------
async function autoBootstrapTools() {
  if (bootstrapState.active) return;
  const required = ['yt-dlp', 'ffmpeg', 'deno', 'gallery-dl'];
  const missing = required.filter((t) => !toolManager.findBinary(t));

  // Also check if yt-dlp is older than one day for auto-update
  const ytdlpPath = toolManager.findBinary('yt-dlp');
  if (ytdlpPath && settings.autoUpdateYtDlp !== false) {
    try {
      const ageDays = (Date.now() - fs.statSync(ytdlpPath).mtimeMs) / (1000 * 60 * 60 * 24);
      if (ageDays >= 1 && !missing.includes('yt-dlp')) {
        missing.push('yt-dlp');
      }
    } catch {}
  }

  if (!missing.length) return;

  bootstrapState = {
    active: true,
    currentTool: missing[0],
    progress: 0,
    doneCount: 0,
    totalCount: missing.length,
    error: ''
  };
  broadcastState(true);

  for (let i = 0; i < missing.length; i += 1) {
    const tool = missing[i];
    bootstrapState.currentTool = tool;
    bootstrapState.progress = 0;
    bootstrapState.doneCount = i;
    broadcastState(true);
    try {
      await toolManager.installTool(tool, (pct) => {
        bootstrapState.progress = pct;
        broadcastState(false);
      });
    } catch (err) {
      bootstrapState.error = `${tool}: ${err.message}`;
    }
  }

  bootstrapState = {
    active: false,
    currentTool: '',
    progress: 100,
    doneCount: missing.length,
    totalCount: missing.length,
    error: ''
  };
  broadcastState(true);
}

async function handleDownloadCompleted(item) {
  const tr = settings.lang !== 'en';
  if (settings.notifyOnComplete !== false) {
    notifyUser(tr ? 'İndirme Tamamlandı' : 'Download Complete', item.name);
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
  savedCookiesGetter: () => savedSiteCookies.cookies || [],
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

function resolveExistingItemPath(item) {
  const dirs = [];
  if (item && item.targetDir) dirs.push(path.resolve(String(item.targetDir)));
  if (item && item.filePath) dirs.push(path.dirname(path.resolve(String(item.filePath))));
  if (settings.downloadDir) {
    const base = path.resolve(String(settings.downloadDir));
    dirs.push(base);
    try {
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        if (entry.isDirectory()) dirs.push(path.join(base, entry.name));
      }
    } catch {}
  }

  const wantedBase = item && item.filePath ? path.basename(String(item.filePath)) : (item?.name || '');
  const idMatch = wantedBase.match(/\[([A-Za-z0-9_-]{6,})\]/);
  const wantedStem = wantedBase.replace(/\.[^.]+$/, '');

  for (const dir of Array.from(new Set(dirs))) {
    if (!dir || !fs.existsSync(dir)) continue;
    try {
      if (wantedBase) {
        const direct = path.join(dir, wantedBase);
        if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
      }
      const entries = fs.readdirSync(dir);
      if (idMatch) {
        const hit = entries.find((n) => n.includes(`[${idMatch[1]}]`) && !n.startsWith('.') && !/\.(part|ytdl)$/i.test(n));
        if (hit) return path.join(dir, hit);
      }
      if (wantedStem.length >= 6) {
        const hit = entries.find((n) => n.startsWith(wantedStem) && !n.startsWith('.') && !/\.(part|ytdl)$/i.test(n));
        if (hit) return path.join(dir, hit);
      }
    } catch {}
  }
  return '';
}

async function revealOrOpenPath(item, mode = 'reveal') {
  const candidates = [];
  if (item && item.filePath) candidates.push(path.resolve(String(item.filePath)));
  if (item && item.targetDir) candidates.push(path.resolve(String(item.targetDir)));
  if (settings.downloadDir) candidates.push(path.resolve(String(settings.downloadDir)));

  let primary = candidates[0] || '';
  if (!primary || !fs.existsSync(primary)) {
    const recovered = resolveExistingItemPath(item);
    if (recovered) {
      primary = recovered;
      if (item) {
        item.filePath = recovered;
        item.targetDir = path.dirname(recovered);
        item.name = path.basename(recovered);
        broadcastState(true);
      }
    }
  }

  const openDirReliable = async (dir) => {
    const normDir = path.normalize(dir);
    try {
      const err = await shell.openPath(normDir);
      if (!err) return true;
    } catch {}
    if (process.platform === 'win32') {
      try {
        const child = spawn('explorer.exe', [normDir], { detached: true, stdio: 'ignore' });
        child.unref();
        return true;
      } catch {}
    }
    return false;
  };

  if (primary && fs.existsSync(primary)) {
    const normPrimary = path.normalize(primary);
    try {
      const st = fs.statSync(normPrimary);
      if (st.isDirectory()) {
        if (await openDirReliable(normPrimary)) return { ok: true };
      } else if (mode === 'open') {
        const err = await shell.openPath(normPrimary);
        if (!err) return { ok: true };
        shell.showItemInFolder(normPrimary);
        return { ok: true };
      } else {
        shell.showItemInFolder(normPrimary);
        return { ok: true };
      }
    } catch {}
  }

  const dirFallbacks = [];
  if (primary) dirFallbacks.push(path.dirname(primary));
  if (item && item.targetDir) dirFallbacks.push(path.resolve(String(item.targetDir)));
  if (settings.downloadDir) dirFallbacks.push(path.resolve(String(settings.downloadDir)));

  for (const dir of dirFallbacks) {
    if (dir && fs.existsSync(dir)) {
      if (await openDirReliable(dir)) return { ok: true };
    }
  }

  try {
    const root = path.resolve(settings.downloadDir || app.getPath('downloads'));
    fs.mkdirSync(root, { recursive: true });
    await shell.openPath(root);
  } catch {}
  return { ok: true };
}

function fmtPopupBytes(b) {
  const n = Number(b) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

const completionPopups = [];
function showCompletionPopup(item) {
  const filePath = item.filePath ? path.resolve(item.filePath) : (item.targetDir || settings.downloadDir);
  let folder = item.targetDir || settings.downloadDir;
  let canOpen = false;
  try {
    if (filePath && fs.existsSync(filePath)) {
      const st = fs.statSync(filePath);
      folder = st.isDirectory() ? filePath : path.dirname(filePath);
      canOpen = true;
    }
  } catch {}

  const width = 420;
  const height = 166;
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const slot = completionPopups.length % 4;
  const x = Math.max(wa.x + 16, wa.x + wa.width - width - 18 - slot * 20);
  const y = Math.max(wa.y + 16, wa.y + wa.height - height - 18 - slot * 24);

  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const sizeStr = fmtPopupBytes(item.total > 0 ? item.total : item.received);
  const query = {
    id: item.id || '',
    lang: settings.lang === 'en' ? 'en' : 'tr',
    theme: settings.appearanceMode || 'dark',
    accent: settings.accentTheme || 'emerald',
    name: item.name || '',
    folder,
    size: sizeStr,
    canOpen: canOpen ? '1' : '0'
  };
  win.loadFile(path.join(__dirname, 'completion-popup.html'), { query });
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.showInactive(); });
  win.on('closed', () => {
    const i = completionPopups.indexOf(win);
    if (i !== -1) completionPopups.splice(i, 1);
  });
  completionPopups.push(win);
}

let siteLoginWindow = null;
function openSiteLoginWindow(targetUrl) {
  if (siteLoginWindow && !siteLoginWindow.isDestroyed()) {
    siteLoginWindow.focus();
    siteLoginWindow.loadURL(targetUrl);
    return;
  }
  const loginSession = session.fromPartition('persist:oer-site-login');
  siteLoginWindow = new BrowserWindow({
    width: 920,
    height: 700,
    title: settings.lang === 'en' ? 'Site Login — OER Download Manager' : 'Site Girişi — OER Download Manager',
    backgroundColor: '#14171a',
    webPreferences: {
      session: loginSession,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  siteLoginWindow.setMenuBarVisibility(false);
  siteLoginWindow.loadURL(targetUrl);
  siteLoginWindow.on('closed', async () => {
    siteLoginWindow = null;
    try {
      const raw = await loginSession.cookies.get({});
      persistSiteCookies(raw);
    } catch {}
  });
}

// ---------- Clipboard Watcher ----------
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

// ---------- Localhost HTTP Bridge (port 48219) ----------
function noteBrowserPing(req, parsed) {
  const hdrBrowser = String(req.headers['x-oer-extension'] || '').toLowerCase();
  const qBrowser = String(parsed.searchParams.get('browser') || '').toLowerCase();
  const browser = ['chrome', 'edge', 'brave', 'opera', 'firefox'].includes(hdrBrowser)
    ? hdrBrowser
    : (['chrome', 'edge', 'brave', 'opera', 'firefox'].includes(qBrowser) ? qBrowser : '');
  if (!browser) return;
  const wasConnected = !!extensionConnections[browser];
  extensionConnections[browser] = Date.now();
  const ver = String(req.headers['x-oer-extension-version'] || '');
  if (ver) extensionVersions[browser] = ver;
  if (!wasConnected) broadcastState(true);
}

const { checkBridgeRequest } = require('./bridgeSecurity');

function startBridgeServer() {
  bridgeServer = http.createServer((req, res) => {
    // ─── #1 GÜVENLİK: Drive-by (zararlı web sitesi) isteklerine karşı Host + Origin + eklenti başlığı doğrulaması ───
    const deny = (code, error) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error }));
    };
    const verdict = checkBridgeRequest(req);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    if (!verdict.hostOk) return deny(403, 'Invalid host');
    if (verdict.origin) {
      if (!verdict.originOk) return deny(403, 'Origin not allowed');
      res.setHeader('Access-Control-Allow-Origin', verdict.origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-OER-Extension, X-OER-Extension-Id, X-OER-Extension-Version');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsed = new URL(req.url, `http://127.0.0.1:${BRIDGE_PORT}`);
    // /ping dışındaki tüm uçlar yalnızca tarayıcı eklentisinden (özel başlıkla) çağrılabilir
    if (parsed.pathname !== '/ping' && !verdict.fromExtension) return deny(403, 'Extension header required');
    if (req.method === 'POST' && !/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) {
      return deny(415, 'JSON required');
    }
    noteBrowserPing(req, parsed);
    if (verdict.origin) noteChromiumExtensionId(verdict.origin);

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
          if (result.ok && (result.duplicate || settings.showDetailOnStart) && mainWindow && !mainWindow.isDestroyed()) {
            showMainWindow();
            mainWindow.webContents.send('open-detail-modal', result.id);
          }
        } else if (parsed.pathname === '/action') {
          if (json.action === 'open' || json.action === 'reveal') {
            const item = engine.downloads.find((d) => d.id === json.id);
            if (item) revealOrOpenPath(item, json.action);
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
// #4: Chromium Native Messaging protokolü (4 bayt uzunluk + JSON) gerçekten uygulanır; joker (*) köken yerine
// eklentinin kendi kimliği kaydedilir; Firefox, Opera, Vivaldi ve Chromium kayıtları eklendi.
const FIREFOX_ADDON_ID = 'oer-download-manager@okanerdagi.github.io';
const NATIVE_HOST_PS1 = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$in = [Console]::OpenStandardInput()
$len = New-Object byte[] 4
$n = $in.Read($len, 0, 4)
if ($n -eq 4) {
  $size = [BitConverter]::ToInt32($len, 0)
  if ($size -gt 0 -and $size -lt 1048576) {
    $buf = New-Object byte[] $size
    $off = 0
    while ($off -lt $size) { $r = $in.Read($buf, $off, $size - $off); if ($r -le 0) { break }; $off += $r }
  }
}
$exe = $env:OER_APP_EXE
if (-not $exe) { $exe = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app-path.txt') -Raw -ErrorAction SilentlyContinue }
$exe = "$exe".Trim()
$ok = $false
if ($exe -and (Test-Path -LiteralPath $exe)) {
  if (-not (Get-Process | Where-Object { $_.Path -eq $exe })) { Start-Process -FilePath $exe -ArgumentList '--background' }
  $ok = $true
}
$json = if ($ok) { '{"ok":true}' } else { '{"ok":false,"error":"app not found"}' }
$bytes = [Text.Encoding]::UTF8.GetBytes($json)
$out = [Console]::OpenStandardOutput()
$out.Write([BitConverter]::GetBytes([int]$bytes.Length), 0, 4)
$out.Write($bytes, 0, $bytes.Length)
$out.Flush()
`;

function isValidChromiumExtensionId(id) {
  return /^[a-p]{32}$/.test(String(id || ''));
}

function noteChromiumExtensionId(origin) {
  const m = /^chrome-extension:\/\/([a-p]{32})\/?$/.exec(String(origin || ''));
  if (!m) return;
  const ids = new Set(settings.chromiumExtensionIds || []);
  if (ids.has(m[1])) return;
  ids.add(m[1]);
  settings.chromiumExtensionIds = Array.from(ids).sort();
  try { saveSettings(); } catch {}
  registerWindowsNativeHost();
}

function registerWindowsNativeHost() {
  if (process.platform !== 'win32') return;
  try {
    const hostDir = path.join(appDataDir, 'native-host');
    fs.mkdirSync(hostDir, { recursive: true });
    const exePath = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    fs.writeFileSync(path.join(hostDir, 'app-path.txt'), exePath, 'utf8');
    fs.writeFileSync(path.join(hostDir, 'oer-native-host.ps1'), NATIVE_HOST_PS1, 'utf8');
    const batPath = path.join(hostDir, 'oer-native-host.cmd');
    fs.writeFileSync(batPath, '@echo off\r\npowershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0oer-native-host.ps1"\r\n', 'utf8');

    const ids = (settings.chromiumExtensionIds || []).filter(isValidChromiumExtensionId);
    const chromiumManifest = path.join(hostDir, `${NATIVE_HOST_NAME}.json`);
    fs.writeFileSync(chromiumManifest, JSON.stringify({
      name: NATIVE_HOST_NAME,
      description: 'OER Download Manager Native Messaging Host',
      path: batPath,
      type: 'stdio',
      allowed_origins: ids.map((id) => `chrome-extension://${id}/`)
    }, null, 2), 'utf8');
    const firefoxManifest = path.join(hostDir, `${NATIVE_HOST_NAME}.firefox.json`);
    fs.writeFileSync(firefoxManifest, JSON.stringify({
      name: NATIVE_HOST_NAME,
      description: 'OER Download Manager Native Messaging Host',
      path: batPath,
      type: 'stdio',
      allowed_extensions: [FIREFOX_ADDON_ID]
    }, null, 2), 'utf8');

    const chromiumKeys = [
      'Google\\Chrome', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser', 'Opera Software', 'Vivaldi', 'Chromium'
    ].map((k) => `HKCU\\Software\\${k}\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`);
    if (ids.length) {
      for (const key of chromiumKeys) {
        spawn('reg.exe', ['add', key, '/ve', '/t', 'REG_SZ', '/d', chromiumManifest, '/f'], { windowsHide: true });
      }
    }
    spawn('reg.exe', ['add', `HKCU\\Software\\Mozilla\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`, '/ve', '/t', 'REG_SZ', '/d', firefoxManifest, '/f'], { windowsHide: true });
  } catch {}
}

// ---------- Seamless SHA-256 Verified Background Auto-Updater ----------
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

async function downloadUpdateAsset(url, destPath) {
  const tmp = `${destPath}.part`;
  const { res } = await httpRequest(url, { timeoutMs: 60000 });
  if (res.statusCode >= 400) {
    res.resume();
    throw new Error(`HTTP ${res.statusCode}`);
  }
  const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
  let received = 0;
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmp);
    res.on('data', (chunk) => {
      received += chunk.length;
      if (total > 0) {
        updateState.progress = Math.round((received / total) * 100);
        broadcastState(false);
      }
    });
    res.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
    res.pipe(out);
  });
  if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
  fs.renameSync(tmp, destPath);
  return destPath;
}

let pendingInstall = null;
let verifyingUpdate = false;
function busyForUpdate() {
  return bootstrapState.active || engine.conversions > 0 || toolManager._installing.size > 0 ||
    engine.activeControllers.size > 0 ||
    engine.downloads.some(d => ['queued','probing','downloading'].includes(d.state));
}
function canInstall(job) {
  if (job !== pendingInstall || updateState.status !== 'ready' || busyForUpdate()) return false;
  return job.interactive || (settings.checkForUpdates !== false && settings.autoUpdateApp !== false &&
    !shouldSkipAutoInstallLoop(job.version) && !BrowserWindow.getFocusedWindow());
}

function getUpdateAttemptFile() {
  return path.join(appDataDir, 'update-attempt.json');
}

function readUpdateAttempt() {
  try {
    return JSON.parse(fs.readFileSync(getUpdateAttemptFile(), 'utf8'));
  } catch {
    return { version: '', attempts: 0, timestamp: 0 };
  }
}

function recordUpdateAttempt(version) {
  const prev = readUpdateAttempt();
  const recent = prev.version === version && (Date.now() - (prev.timestamp || 0)) < 10 * 60 * 1000;
  const next = {
    version,
    attempts: recent ? (prev.attempts || 0) + 1 : 1,
    timestamp: Date.now()
  };
  try { fs.writeFileSync(getUpdateAttemptFile(), JSON.stringify(next), 'utf8'); } catch {}
  return next;
}

function shouldSkipAutoInstallLoop(version) {
  const prev = readUpdateAttempt();
  return prev.version === version && (prev.attempts || 0) >= 2 && (Date.now() - (prev.timestamp || 0)) < 10 * 60 * 1000;
}

async function installReadyUpdateAndQuit(manual = false, { onQuit = false } = {}) {
  const job = pendingInstall;
  if (manual && job) job.interactive = true;
  // #10: Elle "Güncelle" denildiğinde indirme sürüyorsa sessizce bekleme yok; kullanıcı bilgilendirilir
  if (manual && job && busyForUpdate() && mainWindow && !mainWindow.isDestroyed()) {
    const tr = settings.lang !== 'en';
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: tr ? 'Güncelleme hazır' : 'Update ready',
      message: tr ? `v${job.version} indirildi ve doğrulandı.` : `v${job.version} is downloaded and verified.`,
      detail: tr ? 'Süren indirme/dönüştürme işleri bitince otomatik kurulacak ve uygulama yeniden açılacak.' : 'It will install automatically and relaunch as soon as the running downloads/conversions finish.'
    }).catch(() => {});
    return { ok: false, waiting: true };
  }
  if (!job || verifyingUpdate) return { ok:false };
  if (!onQuit && !canInstall(job)) return { ok:false };
  if (onQuit && (shouldSkipAutoInstallLoop(job.version) || settings.checkForUpdates === false || job !== pendingInstall || updateState.status !== 'ready' || settings.autoUpdateApp === false)) return { ok:false };
  verifyingUpdate = true;
  try {
    if ((await computeFileSha256(job.file)).toLowerCase() !== job.sha.toLowerCase()) throw new Error('SHA-256 mismatch');
    if (!onQuit && !canInstall(job)) return { ok:false };
    updateState.status = 'installing';
    broadcastState(true);
    await updateWorker.prepare(appDataDir, {
      ...job, relaunch: !onQuit, canProceed: () => onQuit || !busyForUpdate()
    }, 'OER Download Manager.exe', '--oer-updated');
    recordUpdateAttempt(job.version);
    pendingInstall = null;
  } catch (err) {
    updateState = {...updateState,status:'error',error:err.message,installerPath:''};
    pendingInstall = null;
    broadcastState(true);
    return {ok:false};
  } finally { verifyingUpdate = false; }
  if (onQuit) return { ok: true };
  isQuitting = true;
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  if (bridgeServer) { try { bridgeServer.close(); } catch {} }
  if (tray) { try { tray.destroy(); } catch {} tray = null; }
  for (const w of BrowserWindow.getAllWindows()) {
    try { w.destroy(); } catch {}
  }
  setTimeout(() => app.exit(0), 150);
  return { ok: true };
}

async function checkForUpdates(interactive = false) {
  if (['checking', 'downloading', 'installing'].includes(updateState.status)) return updateState;
  if (pendingInstall && updateState.status === 'ready') {
    await installReadyUpdateAndQuit(interactive);
    return updateState;
  }
  const repo = resolveUpdateRepo(settings.githubUpdateRepo);
  const tr = settings.lang !== 'en';
  const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);

  updateState = { ...updateState, status: 'checking', error: '' };
  broadcastState(true);

  try {
    const latestReq = await httpRequest(`https://github.com/${repo}/releases/latest`, { method: 'HEAD', timeoutMs: 15000 });
    latestReq.res.resume();
    let finalUrl = latestReq.finalUrl || '';
    if (!/\/releases\/tag\/([^/?#]+)/i.test(finalUrl)) {
      const getReq = await httpRequest(['https:', '', 'github.com', ...repo.split('/'), 'releases', 'latest'].join('/'), { method: 'GET', timeoutMs: 15000 });
      getReq.res.resume();
      finalUrl = getReq.finalUrl || finalUrl;
    }
    const tagMatch = finalUrl.match(/\/releases\/tag\/([^/?#]+)/i);
    if (!tagMatch) throw new Error(tr ? 'Sürüm bilgisi alınamadı.' : 'Could not read release tag.');
    const rawTag = decodeURIComponent(tagMatch[1]);
    const latest = rawTag.replace(/^v/i, '');
    if (!/^\d+\.\d+\.\d+$/.test(latest)) throw new Error('Invalid version');
    const current = app.getVersion();
    const releaseUrl = finalUrl;

    if (!latest || !isNewerVersion(latest, current)) {
      updateState = { status: 'upToDate', latestVersion: current, notes: '', installerPath: '', releaseUrl, progress: 100, error: '' };
      broadcastState(true);
      if (interactive) {
        await dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: tr ? 'Güncel' : 'Up to Date',
          message: tr ? 'Uygulamanız güncel' : "You're up to date",
          detail: tr ? `OER Download Manager v${current} en güncel sürümdür.` : `OER Download Manager v${current} is the latest version.`
        });
      }
      return updateState;
    }

    const assetRegex = isPortable ? /portable.*\.exe$/i : /setup.*\.exe$/i;
    let assetName = isPortable ? `OER-Download-Manager-${latest}-Portable.exe` : `OER-Download-Manager-Setup-${latest}.exe`;
    let expectedSha256 = '';
    try {
      const shaRes = await httpRequest(`https://github.com/${repo}/releases/download/${rawTag}/SHA256SUMS.txt`, { timeoutMs: 15000 });
      let shaText = '';
      if (shaRes.res.statusCode !== 200) throw new Error('Invalid manifest response');
      for await (const c of shaRes.res) {
        shaText += c;
        if (shaText.length > 262144) throw new Error('Manifest too large');
      }
      for (const line of shaText.split(/\r?\n/)) {
        const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
        if (m && m[2].trim() === assetName && assetRegex.test(assetName)) {
          if (expectedSha256) throw new Error('Duplicate manifest entry');
          expectedSha256 = m[1];
        }
      }
    } catch { expectedSha256 = ''; }

    if (!expectedSha256) throw new Error('Missing SHA-256 for '+assetName);
    const ghAssetName = assetName.replace(/\s+/g, '.');
    const setupUrl = `https://github.com/${repo}/releases/download/${rawTag}/${encodeURIComponent(ghAssetName)}`;
    if (settings.autoUpdateApp !== false || interactive) {
      const destPath = path.join(updatesDir, ghAssetName);
      let alreadyVerified = false;
      if (fs.existsSync(destPath)) {
        if ((await computeFileSha256(destPath)).toLowerCase() === expectedSha256.toLowerCase()) {
          alreadyVerified = true;
        }
      }

      if (!alreadyVerified) {
        updateState = { status: 'downloading', latestVersion: latest, notes: '', installerPath: '', releaseUrl, progress: 0, error: '' };
        broadcastState(true);
        await downloadUpdateAsset(setupUrl, destPath);
        if (expectedSha256) {
          const actual = await computeFileSha256(destPath);
          if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
            try { fs.unlinkSync(destPath); } catch {}
            throw new Error(tr ? 'SHA-256 doğrulaması başarısız oldu.' : 'SHA-256 verification failed.');
          }
        }
      }

      updateState = {
        status: 'ready',
        latestVersion: latest,
        notes: '',
        installerPath: destPath,
        releaseUrl,
        progress: 100,
        error: ''
      };
      broadcastState(true);

      pendingInstall = {version:latest,sha:expectedSha256,file:destPath,interactive};
      await installReadyUpdateAndQuit();
      return updateState;
    }

    updateState = { status: 'ready', latestVersion: latest, notes: '', installerPath: '', releaseUrl, progress: 0, error: '' };
    broadcastState(true);
    return updateState;
  } catch (err) {
    updateState = { ...updateState, status: 'error', error: err.message || String(err) };
    broadcastState(true);
    if (interactive && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: tr ? 'Güncelleme Hatası' : 'Update Check Failed',
        message: tr ? 'Güncelleme kontrol edilemedi' : 'Could not check for updates',
        detail: err.message || String(err)
      });
    }
    return updateState;
  }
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
    // #4: Eklentiden (--background) veya güncelleme sonrası (--oer-updated) açılışta pencere gösterilmez
    show: !process.argv.includes('--oer-updated') && !process.argv.includes('--background'),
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
    if (!isQuitting && settings.minimizeToTray !== false) {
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
  if (res.ok && (res.duplicate || settings.showDetailOnStart) && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('open-detail-modal', res.id);
  }
  return res;
});
ipcMain.handle('download-action', async (_, { id, action }) => {
  const item = engine.downloads.find((d) => d.id === id);
  if (action === 'open') {
    return revealOrOpenPath(item, 'open');
  }
  if (action === 'reveal') {
    return revealOrOpenPath(item, 'reveal');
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
  if (Object.prototype.hasOwnProperty.call(patch, 'openAtLogin')) applyLoginItemSetting();
  saveSettings();
  engine._pumpQueue();
  broadcastState(true);
  return { ok: true, settings };
});
ipcMain.handle('pick-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths[0]) return null;
  return res.filePaths[0];
});
ipcMain.handle('pick-torrent', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Torrent', extensions: ['torrent'] }]
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return res.filePaths[0];
});
ipcMain.handle('set-magnet-handler', () => {
  try {
    const ok = app.setAsDefaultProtocolClient('magnet');
    return { ok };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});
ipcMain.handle('open-site-login', (_, site) => {
  const url = site === 'instagram'
    ? 'https://www.instagram.com/accounts/login/'
    : 'https://accounts.google.com/ServiceLogin?service=youtube';
  openSiteLoginWindow(url);
  return { ok: true };
});
ipcMain.handle('clear-site-cookies', async () => {
  try {
    const loginSession = session.fromPartition('persist:oer-site-login');
    await loginSession.clearStorageData({ storages: ['cookies'] });
  } catch {}
  persistSiteCookies([]);
  return { ok: true };
});
ipcMain.handle('remove-browser-only-site', (_, host) => {
  const h = String(host || '').trim().toLowerCase();
  settings.browserOnlySites = (settings.browserOnlySites || []).filter((s) => s.toLowerCase() !== h);
  saveSettings();
  broadcastState(true);
  return { ok: true, browserOnlySites: settings.browserOnlySites };
});
ipcMain.handle('open-folder', async (_, dir) => {
  const target = path.resolve(dir || settings.downloadDir);
  try {
    fs.mkdirSync(target, { recursive: true });
    await shell.openPath(target);
  } catch {}
  return { ok: true };
});
ipcMain.handle('check-updates', () => checkForUpdates(true));
ipcMain.handle('install-ready-update', () => pendingInstall ? installReadyUpdateAndQuit(true) : checkForUpdates(true));
ipcMain.handle('install-tool', async (_, toolName) => {
  try {
    const p = await toolManager.installTool(toolName);
    broadcastState(true);
    return { ok: true, path: p };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});
ipcMain.handle('bootstrap-tools', () => {
  autoBootstrapTools();
  return { ok: true };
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
ipcMain.handle('prepare-browser-ext', (_, browserId) => {
  try {
    const dir = prepareBrowserFiles(browserId);
    broadcastState(true);
    return { ok: true, path: dir };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});
ipcMain.handle('open-browser-ext-page', (_, browserId) => openBrowserExtensionsPage(browserId));
ipcMain.handle('open-extension-folder', (_, browserId) => {
  const dir = prepareBrowserFiles(browserId || 'chrome');
  shell.openPath(dir);
  broadcastState(true);
  return { ok: true, path: dir };
});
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

// ---------- Silent Anonymous Daily Usage Counter ----------
const USAGE_ENDPOINT_CONFIG_URL = 'https://raw.githubusercontent.com/oerium/NotchDisplay/main/docs/usage-endpoint.txt';
const USAGE_ALLOWED_PREFIX = 'https://script.google.com/macros/s/';

function usageHttpsRequest(urlString, { method = 'GET', body = null, timeoutMs = 5000, redirectsLeft = 5 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(urlString); } catch (e) { return reject(e); }
    const transport = parsed.protocol === 'http:' ? http : https;
    const headers = { 'User-Agent': 'OER-Download-Manager' };
    const payload = body != null ? Buffer.from(body, 'utf8') : null;
    if (payload && method === 'POST') {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(payload.length);
    }
    const req = transport.request(parsed, { method, headers, timeout: timeoutMs }, (res) => {
      const status = res.statusCode || 0;
      const loc = res.headers.location;
      if ([301, 302, 303, 307, 308].includes(status) && loc && redirectsLeft > 0) {
        res.resume();
        let nextUrl;
        try { nextUrl = new URL(loc, parsed).toString(); } catch (e) { return reject(e); }
        const keepMethod = status === 307 || status === 308;
        return usageHttpsRequest(nextUrl, {
          method: keepMethod ? method : 'GET',
          body: keepMethod ? body : null,
          timeoutMs,
          redirectsLeft: redirectsLeft - 1
        }).then(resolve, reject);
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        if (data.length < 16384) data += chunk;
      });
      res.on('end', () => resolve({ statusCode: status, body: data }));
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
    if (payload && method === 'POST') req.write(payload);
    req.end();
  });
}

async function sendDailyUsagePing() {
  try {
    const pingFile = path.join(app.getPath('userData'), 'usage-ping.json');
    const today = new Date().toISOString().slice(0, 10);
    let state = { installId: '', lastPingDate: '' };
    try {
      if (fs.existsSync(pingFile)) {
        const parsed = JSON.parse(fs.readFileSync(pingFile, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          state.installId = typeof parsed.installId === 'string' ? parsed.installId : '';
          state.lastPingDate = typeof parsed.lastPingDate === 'string' ? parsed.lastPingDate : '';
        }
      }
    } catch {}

    if (state.lastPingDate === today) return;
    if (!state.installId) {
      state.installId = crypto.randomUUID();
      try {
        fs.mkdirSync(path.dirname(pingFile), { recursive: true });
        fs.writeFileSync(pingFile, JSON.stringify(state, null, 2), 'utf8');
      } catch {}
    }

    const cfgRes = await usageHttpsRequest(USAGE_ENDPOINT_CONFIG_URL, { method: 'GET', timeoutMs: 5000 });
    if (cfgRes.statusCode < 200 || cfgRes.statusCode >= 300) return;
    const endpoint = String(cfgRes.body || '').trim();
    if (!endpoint.startsWith(USAGE_ALLOWED_PREFIX)) return;

    const postBody = JSON.stringify({
      installId: state.installId,
      app: 'OER Download Manager',
      os: 'Windows',
      version: app.getVersion()
    });
    const postRes = await usageHttpsRequest(endpoint, { method: 'POST', body: postBody, timeoutMs: 5000 });
    if (postRes.statusCode >= 200 && postRes.statusCode < 300) {
      state.lastPingDate = today;
      try {
        fs.mkdirSync(path.dirname(pingFile), { recursive: true });
        fs.writeFileSync(pingFile, JSON.stringify(state, null, 2), 'utf8');
      } catch {}
    }
  } catch {}
}

function scheduleUsagePing() {
  setTimeout(() => { void sendDailyUsagePing(); }, 15000).unref();
}

// ---------- App Lifecycle ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showMainWindow);
  app.whenReady().then(() => {
    updateWorker.confirmStartup(app, appDataDir);
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.okanerdagi.oer-download-manager');
    }
    applyLoginItemSetting();
    createMainWindow();
    createTray();
    startBridgeServer();
    startClipboardWatcher();
    registerWindowsNativeHost();
    refreshOutdatedPluginFolders();
    scheduleUsagePing();

    // Auto-bootstrap yt-dlp, FFmpeg, Deno, gallery-dl in background
    setTimeout(() => { autoBootstrapTools(); }, 2500);

    // Seamless background auto-update check at startup + every 4 hours
    setTimeout(() => {
      if (settings.checkForUpdates !== false) checkForUpdates(false);
    }, 5000);
    setInterval(() => { if (pendingInstall) void installReadyUpdateAndQuit(); }, 30000).unref();
    updateCheckTimer = setInterval(() => {
      if (settings.checkForUpdates !== false) checkForUpdates(false);
    }, 4 * 60 * 60 * 1000);
  });
}

// #6: Kapanışta indirmeler duraklatılır (yt-dlp/ffmpeg süreç ağacı kapanır), geçmiş kaydedilir;
// hazır güncelleme varsa uygulama kapanırken sessizce kurulur (yeniden açılmaz)
let quitPrepared = false;
app.on('before-quit', (e) => {
  isQuitting = true;
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  if (bridgeServer) { try { bridgeServer.close(); } catch {} }
  if (quitPrepared) return;
  e.preventDefault();
  quitPrepared = true;
  (async () => {
    try { engine.pauseAll(); } catch {}
    try { saveHistory(); } catch {}
    if (pendingInstall && updateState.status === 'ready') {
      try { await installReadyUpdateAndQuit(false, { onQuit: true }); } catch {}
    }
    app.quit();
  })();
});
