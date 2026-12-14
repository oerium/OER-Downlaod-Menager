'use strict';

const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell, nativeImage, Notification } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const crypto = require('crypto');

const BRIDGE_PORT = 48219;
const DEFAULT_REPO = 'oerium/OER-Downlaod-Menager';
const EXT_VERSION = '1.4.3';
const CAPTURE_EXTS = ['zip', 'rar', '7z', 'exe', 'msi', 'dmg', 'pkg', 'iso', 'pdf', 'mp4', 'mkv', 'webm', 'mov', 'mp3', 'm4a', 'flac'];

const SOCIAL_HOSTS = [
  'youtube.com', 'youtu.be', 'instagram.com', 'vimeo.com', 'facebook.com', 'fb.watch',
  'linkedin.com', 'behance.net', 'twitter.com', 'x.com', 'tiktok.com', 'pinterest.com',
  'pin.it', 'reddit.com', 'redd.it', 'twitch.tv', 'clips.twitch.tv'
];

let mainWindow = null;
let tray = null;
let isQuitting = false;
let bridgeRunning = false;
let bridgeServer = null;

const appDataDir = path.join(app.getPath('appData'), 'OER Download Manager');
const binDir = path.join(appDataDir, 'bin');
const settingsPath = path.join(appDataDir, 'settings.json');
const historyPath = path.join(appDataDir, 'downloads.json');

fs.mkdirSync(appDataDir, { recursive: true });
fs.mkdirSync(binDir, { recursive: true });

const defaultSettings = {
  lang: 'tr',
  downloadDir: path.join(app.getPath('downloads'), 'OER Download Manager'),
  segmentCount: 12,
  speedLimitKBps: 0,
  githubUpdateRepo: DEFAULT_REPO,
  checkForUpdates: true,
  showCompletePopup: true
};

let settings = { ...defaultSettings };
try {
  if (fs.existsSync(settingsPath)) {
    settings = { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
  }
} catch {}
fs.mkdirSync(settings.downloadDir, { recursive: true });

let downloads = [];
const activeControllers = new Map();

try {
  if (fs.existsSync(historyPath)) {
    const saved = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    if (Array.isArray(saved)) {
      downloads = saved.map((d) => ({
        ...d,
        state: d.state === 'downloading' || d.state === 'probing' ? 'paused' : d.state,
        speed: 0
      }));
    }
  }
} catch {}

function saveSettings() {
  try { fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2)); } catch {}
}

function saveHistory() {
  try {
    const slim = downloads.slice(0, 200).map(({ cookies, ...rest }) => rest);
    fs.writeFileSync(historyPath, JSON.stringify(slim, null, 2));
  } catch {}
}

function isSocialURL(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    return SOCIAL_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  } catch {
    return false;
  }
}

function findBinary(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const local = path.join(binDir, exe);
  if (fs.existsSync(local)) return local;
  const envPath = (process.env.PATH || '').split(path.delimiter);
  for (const dir of envPath) {
    if (!dir) continue;
    const candidate = path.join(dir, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function getPublicState() {
  const activeCount = downloads.filter((d) => d.state === 'downloading' || d.state === 'probing').length;
  const totalSpeed = downloads.reduce((sum, d) => sum + (d.state === 'downloading' ? (d.speed || 0) : 0), 0);
  const doneCount = downloads.filter((d) => d.state === 'completed').length;
  return {
    version: app.getVersion(),
    settings,
    bridgeRunning,
    bridgePort: BRIDGE_PORT,
    ytdlpPath: findBinary('yt-dlp'),
    galleryDlPath: findBinary('gallery-dl'),
    activeCount,
    totalSpeed,
    doneCount,
    items: downloads
  };
}

let broadcastTimer = null;
function broadcastState(immediate = false) {
  if (immediate) {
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

function sanitizeFileName(name, fallback = 'download.bin') {
  const clean = String(name || '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return clean || fallback;
}

function uniqueFilePath(dir, fileName) {
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  let candidate = path.join(dir, fileName);
  let n = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${n})${ext}`);
    n += 1;
  }
  return candidate;
}

function httpRequest(targetUrl, options = {}, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 8) return reject(new Error('Too many redirects'));
    let parsed;
    try { parsed = new URL(targetUrl); } catch (e) { return reject(e); }
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.request(parsed, {
      method: options.method || 'GET',
      headers: {
        'User-Agent': options.userAgent || 'OER-Download-Manager/1.0 (Windows)',
        ...(options.headers || {})
      },
      timeout: 25000
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, parsed).toString();
        return resolve(httpRequest(nextUrl, options, redirectCount + 1));
      }
      resolve({ res, finalUrl: parsed.toString() });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('Request timeout')); });
    if (options.signal) {
      if (options.signal.aborted) { req.destroy(new Error('Aborted')); return; }
      options.signal.addEventListener('abort', () => req.destroy(new Error('Aborted')), { once: true });
    }
    req.end();
  });
}

async function startSegmentedHttpDownload(item) {
  const ctrl = new AbortController();
  activeControllers.set(item.id, { abort: () => ctrl.abort(), kind: 'http' });
  item.state = 'probing';
  item.error = '';
  item.speed = 0;
  broadcastState(true);

  const reqHeaders = {};
  if (item.referer) reqHeaders.Referer = item.referer;
  if (item.cookieHeader) reqHeaders.Cookie = item.cookieHeader;

  try {
    let total = 0;
    let acceptRanges = false;
    let finalUrl = item.url;
    let serverName = '';

    try {
      const head = await httpRequest(item.url, { method: 'HEAD', headers: reqHeaders, userAgent: item.userAgent, signal: ctrl.signal });
      finalUrl = head.finalUrl;
      total = parseInt(head.res.headers['content-length'] || '0', 10) || 0;
      acceptRanges = String(head.res.headers['accept-ranges'] || '').toLowerCase().includes('bytes');
      const cd = head.res.headers['content-disposition'] || '';
      const m = cd.match(/filename\*?=(?:UTF-8''|")?([^";\r\n"]+)/i);
      if (m) serverName = decodeURIComponent(m[1].trim());
      head.res.resume();
    } catch {}

    if (!item.name || item.name === 'download.bin') {
      const urlName = decodeURIComponent(path.basename(new URL(finalUrl).pathname) || 'download.bin');
      item.name = sanitizeFileName(serverName || urlName, 'download.bin');
    }

    if (!item.filePath) {
      item.filePath = uniqueFilePath(settings.downloadDir, item.name);
      item.name = path.basename(item.filePath);
    }

    item.total = total;
    item.received = 0;
    item.state = 'downloading';
    broadcastState(true);

    const segCount = (acceptRanges && total > 2 * 1024 * 1024) ? Math.max(1, Math.min(32, Number(settings.segmentCount) || 12)) : 1;

    let lastBytes = 0;
    let lastTick = Date.now();
    const speedTimer = setInterval(() => {
      const now = Date.now();
      const dt = (now - lastTick) / 1000;
      if (dt > 0.2) {
        item.speed = Math.max(0, Math.round((item.received - lastBytes) / dt));
        lastBytes = item.received;
        lastTick = now;
        broadcastState();
      }
    }, 500);

    try {
      if (segCount === 1) {
        const { res } = await httpRequest(finalUrl, { method: 'GET', headers: reqHeaders, userAgent: item.userAgent, signal: ctrl.signal });
        if (res.statusCode >= 400) throw new Error(`HTTP ${res.statusCode}`);
        if (!item.total && res.headers['content-length']) {
          item.total = parseInt(res.headers['content-length'], 10) || 0;
        }
        await new Promise((resolve, reject) => {
          const out = fs.createWriteStream(item.filePath);
          res.on('data', (chunk) => { item.received += chunk.length; });
          res.on('error', reject);
          out.on('error', reject);
          out.on('finish', resolve);
          ctrl.signal.addEventListener('abort', () => { res.destroy(); out.destroy(); reject(new Error('Aborted')); }, { once: true });
          res.pipe(out);
        });
      } else {
        const fd = fs.openSync(item.filePath, 'w');
        try {
          fs.ftruncateSync(fd, total);
          const chunkSize = Math.ceil(total / segCount);
          const tasks = [];
          for (let i = 0; i < segCount; i += 1) {
            const start = i * chunkSize;
            const end = Math.min(total - 1, start + chunkSize - 1);
            if (start > end) continue;
            tasks.push((async () => {
              const { res } = await httpRequest(finalUrl, {
                method: 'GET',
                headers: { ...reqHeaders, Range: `bytes=${start}-${end}` },
                userAgent: item.userAgent,
                signal: ctrl.signal
              });
              if (res.statusCode !== 206 && res.statusCode !== 200) {
                throw new Error(`HTTP ${res.statusCode}`);
              }
              let offset = start;
              let winStart = Date.now();
              let winBytes = 0;
              for await (const chunk of res) {
                if (ctrl.signal.aborted) throw new Error('Aborted');
                fs.writeSync(fd, chunk, 0, chunk.length, offset);
                offset += chunk.length;
                item.received += chunk.length;
                const limitKB = Number(settings.speedLimitKBps) || 0;
                if (limitKB > 0) {
                  const perSegBps = (limitKB * 1024) / Math.max(1, segCount);
                  winBytes += chunk.length;
                  const elapsed = (Date.now() - winStart) / 1000;
                  const expected = winBytes / perSegBps;
                  if (expected > elapsed) {
                    await new Promise((r) => setTimeout(r, Math.min(800, Math.round((expected - elapsed) * 1000))));
                  }
                  if (elapsed >= 1) { winStart = Date.now(); winBytes = 0; }
                }
              }
            })());
          }
          await Promise.all(tasks);
        } finally {
          fs.closeSync(fd);
        }
      }

      clearInterval(speedTimer);
      item.state = 'completed';
      item.speed = 0;
      if (item.total > 0) item.received = item.total;
      saveHistory();
      broadcastState(true);
      notifyUser(
        settings.lang === 'tr' ? 'İndirme Tamamlandı' : 'Download Complete',
        item.name
      );
      if (item.isAppUpdate && item.filePath && fs.existsSync(item.filePath)) {
        promptInstallUpdate(item.filePath);
      } else {
        showCompletionPopup(item);
      }
    } catch (err) {
      clearInterval(speedTimer);
      throw err;
    }
  } catch (err) {
    if (ctrl.signal.aborted) {
      if (item.state !== 'cancelled') item.state = 'paused';
    } else {
      item.state = 'failed';
      item.error = err.message || String(err);
    }
    item.speed = 0;
    saveHistory();
    broadcastState(true);
  } finally {
    activeControllers.delete(item.id);
  }
}

function writeCookiesTxt(cookies) {
  if (!Array.isArray(cookies) || !cookies.length) return null;
  const file = path.join(os.tmpdir(), `oer-cookies-${crypto.randomBytes(6).toString('hex')}.txt`);
  const lines = ['# Netscape HTTP Cookie File'];
  for (const c of cookies) {
    const domain = c.domain || '';
    const flag = domain.startsWith('.') ? 'TRUE' : 'FALSE';
    const secure = c.secure ? 'TRUE' : 'FALSE';
    const exp = Math.floor(Number(c.expirationDate) || 0);
    lines.push([domain, flag, c.path || '/', secure, exp, c.name || '', c.value || ''].join('\t'));
  }
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
  return file;
}

async function startVideoOrSocialDownload(item) {
  const ytdlp = findBinary('yt-dlp');
  if (!ytdlp) {
    item.state = 'failed';
    item.error = settings.lang === 'tr'
      ? 'yt-dlp.exe bulunamadı. Ayarlar > "yt-dlp İndir / Güncelle" butonuna tıklayıp tek tıkla kurabilirsiniz.'
      : 'yt-dlp.exe not found. Open Settings and click "Download / Update yt-dlp".';
    saveHistory();
    broadcastState(true);
    return;
  }

  item.state = 'downloading';
  item.error = '';
  item.speed = 0;
  broadcastState(true);

  const outDir = path.join(settings.downloadDir, 'Video');
  fs.mkdirSync(outDir, { recursive: true });
  const cookieFile = writeCookiesTxt(item.cookies);

  const args = [
    '--newline',
    '--progress',
    '-N', String(Math.max(4, Math.min(16, Number(settings.segmentCount) || 12))),
    '--retries', '10',
    '--fragment-retries', '10',
    '-o', path.join(outDir, '%(title).140B [%(id)s].%(ext)s')
  ];

  if (cookieFile) args.push('--cookies', cookieFile);
  if (Number(settings.speedLimitKBps) > 0) {
    args.push('--limit-rate', `${Number(settings.speedLimitKBps)}K`);
  }

  const opts = item.options || {};
  const audioFmt = opts.audioFormat || (['mp3', 'wav', 'm4a'].includes(opts.mode) ? opts.mode : '');
  if (opts.mode === 'audio' || audioFmt || opts.audioOnly) {
    const fmt = ['mp3', 'wav', 'm4a'].includes(audioFmt) ? audioFmt : 'mp3';
    args.push('-f', 'ba/b', '-x', '--audio-format', fmt, '--audio-quality', '0');
  } else if (opts.mode === 'subtitles' || opts.subtitlesOnly) {
    args.push('--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', 'tr,en', '--sub-format', 'srt/vtt/best', '--sleep-subtitles', '2', '--ignore-errors');
  } else {
    const q = opts.quality || (opts.maxHeight ? String(opts.maxHeight) : 'best');
    if (q !== 'best' && /^\d+$/.test(String(q))) {
      args.push('-f', `bv*[height<=${q}][ext=mp4]+ba[ext=m4a]/b[height<=${q}][ext=mp4]/b[height<=${q}]/best`);
    } else {
      args.push('-f', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/best');
    }
    args.push('--merge-output-format', 'mp4');
  }

  const tStart = String(opts.trimStart || '').trim();
  const tEnd = String(opts.trimEnd || '').trim();
  if (tStart || tEnd) {
    args.push('--download-sections', `*${tStart || '00:00:00'}-${tEnd || 'inf'}`, '--force-keyframes-at-cuts');
  }
  args.push(item.url);

  const proc = spawn(ytdlp, args, { windowsHide: true });
  activeControllers.set(item.id, { abort: () => { try { proc.kill(); } catch {} }, kind: 'ytdlp' });

  let stderrBuf = '';
  let lastDest = '';

  const parseLine = (line) => {
    const destMatch = line.match(/Destination:\s+(.+)$/i) || line.match(/Merging formats into\s+"([^"]+)"/i);
    if (destMatch) {
      lastDest = destMatch[1].trim();
      item.filePath = lastDest;
      item.name = path.basename(lastDest);
    }
    const pctMatch = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
    if (pctMatch) {
      const pct = parseFloat(pctMatch[1]);
      item.total = 1000;
      item.received = Math.round(pct * 10);
    }
    const speedMatch = line.match(/at\s+([\d.]+)\s*(KiB|MiB|GiB|KB|MB|GB)\/s/i);
    if (speedMatch) {
      const val = parseFloat(speedMatch[1]);
      const unit = speedMatch[2].toUpperCase();
      const mult = unit.startsWith('G') ? 1024 ** 3 : unit.startsWith('M') ? 1024 ** 2 : 1024;
      item.speed = Math.round(val * mult);
    }
    broadcastState();
  };

  proc.stdout.on('data', (d) => String(d).split(/\r?\n/).forEach(parseLine));
  proc.stderr.on('data', (d) => {
    const text = String(d);
    stderrBuf += text;
    text.split(/\r?\n/).forEach(parseLine);
  });

  proc.on('close', (code) => {
    activeControllers.delete(item.id);
    if (cookieFile) { try { fs.unlinkSync(cookieFile); } catch {} }
    item.speed = 0;
    if (code === 0) {
      item.state = 'completed';
      item.total = item.total || 1000;
      item.received = item.total;
      if (!item.filePath) item.filePath = outDir;
      notifyUser(settings.lang === 'tr' ? 'İndirme Tamamlandı' : 'Download Complete', item.name);
      showCompletionPopup(item);
    } else if (item.state !== 'paused' && item.state !== 'cancelled') {
      item.state = 'failed';
      item.error = (stderrBuf.trim().split(/\r?\n/).slice(-2).join(' ') || `yt-dlp exit ${code}`).slice(0, 260);
    }
    saveHistory();
    broadcastState(true);
  });
}

function addDownload(req) {
  const rawUrl = String(req.url || '').trim();
  if (!rawUrl) return { ok: false, error: 'URL missing' };

  const mode = req.options?.mode || req.kind || 'auto';
  const isVideo = ['video', 'audio', 'mp3', 'wav', 'm4a', 'subtitles'].includes(mode) || (mode === 'auto' && isSocialURL(rawUrl));

  let fallbackName = req.filename || '';
  if (!fallbackName) {
    try {
      const u = new URL(rawUrl);
      fallbackName = decodeURIComponent(path.basename(u.pathname)) || u.hostname;
    } catch {
      fallbackName = 'download';
    }
  }

  const item = {
    id: crypto.randomUUID(),
    url: rawUrl,
    name: sanitizeFileName(fallbackName, 'download'),
    kind: isVideo ? 'video' : 'file',
    state: 'probing',
    received: 0,
    total: 0,
    speed: 0,
    referer: req.referer || '',
    userAgent: req.userAgent || '',
    cookieHeader: req.cookieHeader || '',
    cookies: req.cookies || [],
    options: req.options || {},
    filePath: '',
    error: '',
    isAppUpdate: !!req.isAppUpdate,
    createdAt: Date.now()
  };

  downloads.unshift(item);
  saveHistory();
  broadcastState(true);

  if (isVideo) {
    startVideoOrSocialDownload(item);
  } else {
    startSegmentedHttpDownload(item);
  }
  return { ok: true, id: item.id };
}

function handleDownloadAction(id, action) {
  const idx = downloads.findIndex((d) => d.id === id);
  if (idx === -1) return { ok: false, error: 'Not found' };
  const item = downloads[idx];
  const ctrl = activeControllers.get(id);

  if (action === 'pause') {
    item.state = 'paused';
    if (ctrl) ctrl.abort();
  } else if (action === 'cancel') {
    item.state = 'cancelled';
    if (ctrl) ctrl.abort();
  } else if (action === 'resume') {
    if (item.kind === 'video') startVideoOrSocialDownload(item);
    else startSegmentedHttpDownload(item);
  } else if (action === 'open' && item.filePath && fs.existsSync(item.filePath)) {
    shell.openPath(item.filePath);
  } else if (action === 'reveal') {
    if (item.filePath && fs.existsSync(item.filePath)) shell.showItemInFolder(item.filePath);
    else shell.openPath(settings.downloadDir);
  } else if (action === 'remove') {
    if (ctrl) ctrl.abort();
    downloads.splice(idx, 1);
  }

  saveHistory();
  broadcastState(true);
  return { ok: true };
}

function notifyUser(title, body) {
  try {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
  } catch {}
}

function showCompletionPopup(item) {
  if (settings.showCompletePopup === false) return;
  const tr = settings.lang === 'tr';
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

// ---------- Localhost HTTP Bridge (port 48219, identical to macOS) ----------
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
        extensionVersion: EXT_VERSION,
        captureExtensions: CAPTURE_EXTS,
        browserOnlySites: []
      }));
      return;
    }

    if (req.method === 'GET' && parsed.pathname === '/downloads') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        items: downloads.slice(0, 50).map((d) => ({
          id: d.id, name: d.name, url: d.url, state: d.state,
          received: d.received, total: d.total, speed: d.speed
        }))
      }));
      return;
    }

    if (req.method === 'POST' && (parsed.pathname === '/download' || parsed.pathname === '/action')) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; if (body.length > 2 * 1024 * 1024) req.destroy(); });
      req.on('end', () => {
        let json = {};
        try { json = JSON.parse(body || '{}'); } catch {}
        const result = parsed.pathname === '/download'
          ? addDownload(json)
          : handleDownloadAction(json.id, json.action);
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

// ---------- GitHub Releases Auto-Updater (Unified with macOS: oerium/OER-Downlaod-Menager) ----------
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
  const tr = settings.lang === 'tr';
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: tr ? 'Güncelleme İndirildi' : 'Update Downloaded',
    message: tr ? 'Yeni sürüm kurulumu hazır' : 'New version installer is ready',
    detail: tr
      ? 'Kurulum dosyasını şimdi çalıştırıp OER Download Manager uygulamasını güncelleyebilirsiniz.'
      : 'You can launch the installer now to update OER Download Manager.',
    buttons: [tr ? 'Kurulumu Başlat' : 'Run Installer', tr ? 'Klasörde Göster' : 'Show in Folder', tr ? 'Sonra' : 'Later']
  });
  if (response === 0) {
    shell.openPath(installerPath);
  } else if (response === 1) {
    shell.showItemInFolder(installerPath);
  }
}

async function checkForUpdates(interactive = false) {
  const repo = (settings.githubUpdateRepo || DEFAULT_REPO).trim() || DEFAULT_REPO;
  const tr = settings.lang === 'tr';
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

    // Prefer Windows Setup .exe, fallback to any .exe
    const setupAsset = assets.find((a) => /setup.*\.exe$/i.test(a.name || ''))
      || assets.find((a) => /\.exe$/i.test(a.name || ''));

    if (latest && isNewerVersion(latest, current)) {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: tr ? 'Yeni Güncelleme Mevcut' : 'Update Available',
        message: tr
          ? `OER Download Manager v${latest} sürümü hazır`
          : `OER Download Manager v${latest} is available`,
        detail: (tr
          ? `Mevcut sürümünüz: v${current}\n\n`
          : `Current version: v${current}\n\n`) + String(data.body || '').slice(0, 500),
        buttons: [
          setupAsset ? (tr ? 'Güncellemeyi İndir (.exe)' : 'Download Update (.exe)') : (tr ? 'Sürüm Sayfasını Aç' : 'Open Release Page'),
          tr ? 'Sonra' : 'Later'
        ]
      });
      if (response === 0) {
        if (setupAsset && setupAsset.browser_download_url) {
          showMainWindow();
          addDownload({
            url: setupAsset.browser_download_url,
            filename: setupAsset.name,
            kind: 'file',
            isAppUpdate: true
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

async function installYtDlpBinary() {
  const url = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
  const dest = path.join(binDir, 'yt-dlp.exe');
  const { res } = await httpRequest(url, {});
  if (res.statusCode >= 400) throw new Error(`HTTP ${res.statusCode}`);
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    res.pipe(out);
    res.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
  });
  broadcastState(true);
  return { ok: true, path: dest };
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
  if (fs.existsSync(bundled)) {
    copyDirRecursive(bundled, target);
  } else {
    fs.mkdirSync(target, { recursive: true });
  }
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
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 980,
    height: 660,
    minWidth: 680,
    minHeight: 460,
    title: 'OER Download Manager',
    backgroundColor: '#0f1214',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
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
  const tr = settings.lang === 'tr';
  const activeCount = downloads.filter((d) => d.state === 'downloading').length;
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
    { label: tr ? 'Tümünü Duraklat' : 'Pause All', click: () => downloads.forEach((d) => { if (d.state === 'downloading') handleDownloadAction(d.id, 'pause'); }) },
    { label: tr ? 'Tümünü Devam Ettir' : 'Resume All', click: () => downloads.forEach((d) => { if (d.state === 'paused') handleDownloadAction(d.id, 'resume'); }) },
    { type: 'separator' },
    { label: tr ? 'Güncellemeleri Kontrol Et…' : 'Check for Updates…', click: () => checkForUpdates(true) },
    { type: 'separator' },
    { label: tr ? 'Çıkış' : 'Quit', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`OER Download Manager — ${statusText}`);
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray.png');
  const fallbackPath = path.join(__dirname, 'assets', 'icon.png');
  const img = nativeImage.createFromPath(fs.existsSync(iconPath) ? iconPath : fallbackPath);
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.on('click', showMainWindow);
  refreshTrayMenu();
}

// ---------- IPC ----------
ipcMain.handle('get-state', () => getPublicState());
ipcMain.handle('add-download', (_, req) => addDownload(req));
ipcMain.handle('download-action', (_, { id, action }) => handleDownloadAction(id, action));
ipcMain.handle('pause-all', () => {
  downloads.forEach((d) => { if (d.state === 'downloading' || d.state === 'probing') handleDownloadAction(d.id, 'pause'); });
  return { ok: true };
});
ipcMain.handle('resume-all', () => {
  downloads.forEach((d) => { if (d.state === 'paused' || d.state === 'failed') handleDownloadAction(d.id, 'resume'); });
  return { ok: true };
});
ipcMain.handle('clear-completed', () => {
  downloads = downloads.filter((d) => d.state !== 'completed');
  saveHistory();
  broadcastState(true);
  return { ok: true };
});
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
ipcMain.handle('check-updates', () => checkForUpdates(true));
ipcMain.handle('install-ytdlp', async () => {
  try { return await installYtDlpBinary(); } catch (e) { return { ok: false, error: e.message || String(e) }; }
});
ipcMain.handle('open-extension-folder', () => openExtensionFolder());
ipcMain.handle('open-external', (_, url) => shell.openExternal(url));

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
    setTimeout(() => {
      if (settings.checkForUpdates) checkForUpdates(false);
    }, 6000);
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (bridgeServer) { try { bridgeServer.close(); } catch {} }
});
