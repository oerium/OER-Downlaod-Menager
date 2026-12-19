'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

/** #6: Windows'ta yalnızca yt-dlp değil, alt ffmpeg.exe dahil tüm süreç ağacı kapatılır (yetim süreç / dosya kilidi kalmaz). */
/** #17: Windows'ta EPERM/EBUSY (antivirüs, Explorer önizleme kilidi) için kısa aralıklarla yeniden dener. */
function renameWithRetrySync(from, to, attempts = 12) {
  for (let i = 0; i < attempts; i++) {
    try { fs.renameSync(from, to); return; } catch (err) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(err.code) || i === attempts - 1) throw err;
      const until = Date.now() + 250 * (i + 1);
      while (Date.now() < until) { /* kısa bekleme */ }
    }
  }
}

function killTree(proc) {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  if (process.platform === 'win32' && proc.pid) {
    try {
      execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true }, () => {});
      return;
    } catch {}
  }
  try { proc.kill(); } catch {}
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SOCIAL_HOSTS = [
  'youtube.com', 'youtu.be', 'youtube-nocookie.com',
  'instagram.com', 'vimeo.com', 'facebook.com', 'fb.watch',
  'linkedin.com', 'behance.net', 'twitter.com', 'x.com',
  'tiktok.com', 'pinterest.com', 'pin.it', 'reddit.com', 'redd.it',
  'twitch.tv', 'clips.twitch.tv', 'dailymotion.com', 'soundcloud.com'
];

const CATEGORY_EXTS = {
  image: new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'tiff', 'tif', 'svg', 'psd', 'ai', 'raw', 'cr2', 'nef', 'ico']),
  music: new Set(['mp3', 'm4a', 'aac', 'flac', 'wav', 'ogg', 'opus', 'wma', 'aiff', 'alac']),
  video: new Set(['mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi', 'flv', 'wmv', 'mpg', 'mpeg', 'ts', 'm3u8', '3gp']),
  apps: new Set(['dmg', 'pkg', 'app', 'exe', 'msi', 'apk', 'ipa', 'deb', 'rpm', 'appimage', 'jar', 'xpi', 'crx']),
  document: new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'odt', 'ods', 'odp', 'epub', 'mobi', 'csv', 'md', 'pages', 'numbers', 'key', 'srt', 'vtt', 'ass']),
  compressed: new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'iso', 'img', 'cab'])
};

const CATEGORY_FOLDERS = {
  tr: {
    image: 'Resimler',
    music: 'Müzikler',
    video: 'Videolar',
    apps: 'Uygulamalar',
    document: 'Belgeler',
    compressed: 'Arşivler',
    other: 'Diğer'
  },
  en: {
    image: 'Images',
    music: 'Music',
    video: 'Videos',
    apps: 'Apps',
    document: 'Documents',
    compressed: 'Archives',
    other: 'Other'
  }
};

function isTorrentFilePath(raw) {
  const s = String(raw || '').trim();
  if (!s || !/\.torrent$/i.test(s)) return false;
  try {
    return fs.existsSync(s) && fs.statSync(s).isFile();
  } catch {
    return false;
  }
}

function normalizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (isTorrentFilePath(s)) return path.resolve(s);
  if (/^magnet:\?/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?|#)/i.test(s)) {
    return 'https://' + s;
  }
  return s;
}

function isValidDownloadUrl(raw) {
  const s = normalizeUrl(raw);
  if (!s) return false;
  if (isTorrentFilePath(s)) return true;
  if (/^magnet:\?xt=urn:btih:/i.test(s)) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function getHostname(rawUrl) {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isYouTubeUrl(rawUrl) {
  const h = getHostname(rawUrl);
  return ['youtube.com', 'youtu.be', 'youtube-nocookie.com'].some((d) => h === d || h.endsWith('.' + d));
}

function isInstagramUrl(rawUrl) {
  const h = getHostname(rawUrl);
  return h === 'instagram.com' || h.endsWith('.instagram.com');
}

function isSocialUrl(rawUrl) {
  const h = getHostname(rawUrl);
  if (!h) return false;
  return SOCIAL_HOSTS.some((d) => h === d || h.endsWith('.' + d));
}

// #12: Galeri siteleri (gallery-dl motoru) — ham HTML yerine gerçek görseller indirilir
const GALLERY_HOSTS = ['behance.net', 'pinterest.com', 'pin.it', 'x.com', 'twitter.com', 'reddit.com', 'tumblr.com', 'flickr.com', 'deviantart.com', 'artstation.com'];
function isGalleryUrl(rawUrl) {
  const h = getHostname(rawUrl);
  if (!h) return false;
  return GALLERY_HOSTS.some((d) => h === d || h.endsWith('.' + d)) || /^([a-z]{2,3}\.)?pinterest\.[a-z.]{2,6}$/.test(h);
}

function isMagnetUrl(rawUrl) {
  return /^magnet:\?/i.test(String(rawUrl || '').trim());
}

function detectCategory(fileName, kind) {
  if (kind === 'video') return 'video';
  if (kind === 'instagram') return 'image';
  const ext = path.extname(String(fileName || '')).replace(/^\./, '').toLowerCase();
  if (!ext) return 'other';
  for (const [cat, set] of Object.entries(CATEGORY_EXTS)) {
    if (set.has(ext)) return cat;
  }
  return 'other';
}

function sanitizeFileName(name, fallback = 'download.bin') {
  let clean = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\.+$/g, '')
    .trim();
  if (clean.length > 180) {
    const ext = path.extname(clean).slice(0, 20);
    clean = clean.slice(0, 180 - ext.length) + ext;
  }
  return clean || fallback;
}

function fixMojibakeUtf8(str) {
  const s = String(str || '');
  if (!s || !/[\u0080-\u00ff]/.test(s) || /[\u0100-\uffff]/.test(s)) return s;
  try {
    const decoded = Buffer.from(s, 'latin1').toString('utf8');
    if (decoded && decoded !== s && !decoded.includes('\uFFFD')) {
      return decoded;
    }
  } catch {}
  return s;
}

function decodeRfc2047(str) {
  return String(str || '').replace(/=\?([^?]+)\?([BbQq])\?([^?]+)\?=/g, (_, charset, enc, text) => {
    try {
      let buf;
      if (enc.toUpperCase() === 'B') {
        buf = Buffer.from(text, 'base64');
      } else {
        const q = text.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        buf = Buffer.from(q, 'latin1');
      }
      const cs = charset.toLowerCase();
      if (cs.includes('utf-8') || cs.includes('utf8')) return buf.toString('utf8');
      return buf.toString('latin1');
    } catch {
      return text;
    }
  });
}

function parseContentDisposition(cd) {
  if (!cd) return '';
  const star = cd.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\r\n]+)/i);
  if (star) {
    try { return fixMojibakeUtf8(decodeURIComponent(star[1].replace(/^"|"$/g, '').trim())); } catch {}
  }
  const plain = cd.match(/filename\s*=\s*"([^"]+)"/i) || cd.match(/filename\s*=\s*([^;\r\n]+)/i);
  if (plain) {
    let name = decodeRfc2047(plain[1].trim());
    try { name = decodeURIComponent(name); } catch {}
    return fixMojibakeUtf8(name);
  }
  return '';
}

function normalizeTimestamp(raw) {
  const s = String(raw ?? '').trim();
  if (/^inf$/i.test(s)) return 'inf';
  const parts = s.replace(/\./g, ':').split(':');
  if (parts.length > 3 || parts.some(p => !/^\d+$/.test(p) || Number(p) > 99999999)) return '';
  if (parts.length > 1 && (+parts.at(-1) >= 60 || (parts.length === 3 && +parts[1] >= 60))) return '';
  const total = parts.reduce((v,p) => v*60 + Number(p), 0);
  return [Math.floor(total/3600),Math.floor(total/60)%60,total%60].map(n=>String(n).padStart(2,'0')).join(':');
}

function timestampToSeconds(raw) {
  const norm = normalizeTimestamp(raw);
  if (!norm || norm === 'inf') return null;
  return norm.split(':').reduce((v,p) => 60*v + Number(p),0);
}

function validRange(start,end) {
  const s = String(start ?? '').trim(), e = String(end ?? '').trim();
  const begin = timestampToSeconds(s || '0');
  return begin !== null && (!e || /^inf$/i.test(e) || timestampToSeconds(e) > begin);
}

function verifiedOutput(raw, dir, metadata) {
  if (!raw || raw === 'NA') return '';
  const file = path.resolve(dir, raw);
  const root = path.resolve(dir);
  // #5: Windows'ta sürücü harfi / klasör büyük-küçük harf farkı (C:\ vs c:\) yanlış hata üretmez
  const rel = path.relative(root, file);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return '';
  try {
    const usable = f => {
      const st = fs.lstatSync(f);
      if (!st.isFile() || st.size <= 0) return false;
      const r = path.relative(fs.realpathSync(root), fs.realpathSync(f));
      return Boolean(r) && !r.startsWith('..') && !path.isAbsolute(r);
    };
    if (!metadata) return usable(file) ? file : '';
    const {dir:folder,name} = path.parse(file);
    return fs.readdirSync(folder).filter(n=>n.startsWith(name+'.') && metadata.test(n))
      .map(n=>path.join(folder,n)).find(usable) || '';
  } catch { return ''; }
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

function sameSiteHost(hostA, hostB) {
  if (!hostA || !hostB) return false;
  if (hostA === hostB) return true;
  const partsA = hostA.split('.');
  const partsB = hostB.split('.');
  if (partsA.length >= 2 && partsB.length >= 2) {
    return partsA.slice(-2).join('.') === partsB.slice(-2).join('.');
  }
  return false;
}

function httpRequest(targetUrl, options = {}, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 10) return reject(new Error('Too many redirects'));
    let parsed;
    try { parsed = new URL(targetUrl); } catch (e) { return reject(new Error(`Invalid URL: ${targetUrl}`)); }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return reject(new Error(`Unsupported protocol: ${parsed.protocol}`));
    }

    const mod = parsed.protocol === 'https:' ? https : http;
    const headers = {
      'User-Agent': options.userAgent || BROWSER_UA,
      'Accept': '*/*',
      'Accept-Encoding': 'identity',
      ...(options.headers || {})
    };

    const req = mod.request(parsed, {
      method: options.method || 'GET',
      headers,
      timeout: options.timeoutMs || 30000
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, parsed).toString();
        } catch (e) {
          return reject(e);
        }
        const nextHost = new URL(nextUrl).hostname.toLowerCase();
        const curHost = parsed.hostname.toLowerCase();
        const nextHeaders = { ...(options.headers || {}) };
        if (!sameSiteHost(curHost, nextHost)) {
          delete nextHeaders.Cookie;
          delete nextHeaders.cookie;
          delete nextHeaders.Authorization;
          delete nextHeaders.authorization;
        }
        const nextMethod = res.statusCode === 303 ? 'GET' : (options.method || 'GET');
        return resolve(httpRequest(nextUrl, { ...options, method: nextMethod, headers: nextHeaders }, redirectCount + 1));
      }
      resolve({ res, finalUrl: parsed.toString() });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });

    if (options.signal) {
      if (options.signal.aborted) {
        req.destroy(new Error('Aborted'));
        return;
      }
      const onAbort = () => req.destroy(new Error('Aborted'));
      options.signal.addEventListener('abort', onAbort, { once: true });
      req.on('close', () => {
        try { options.signal.removeEventListener('abort', onAbort); } catch {}
      });
    }
    req.end();
  });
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

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('Aborted'));
    const t = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener('abort', () => {
        clearTimeout(t);
        reject(new Error('Aborted'));
      }, { once: true });
    }
  });
}

class ToolManager {
  constructor(binDir, extraDirs = []) {
    this.binDir = binDir;
    this.extraDirs = extraDirs;
    fs.mkdirSync(this.binDir, { recursive: true });
    this._installing = new Map();
  }

  findBinary(name) {
    const exe = process.platform === 'win32' ? `${name}.exe` : name;
    const searchDirs = [this.binDir, ...this.extraDirs];
    for (const dir of searchDirs) {
      if (!dir) continue;
      const p = path.join(dir, exe);
      if (fs.existsSync(p)) return p;
    }
    const envPath = (process.env.PATH || '').split(path.delimiter);
    for (const dir of envPath) {
      if (!dir) continue;
      const p = path.join(dir, exe);
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  getStatus() {
    return {
      ytdlp: this.findBinary('yt-dlp'),
      ffmpeg: this.findBinary('ffmpeg'),
      deno: this.findBinary('deno'),
      galleryDl: this.findBinary('gallery-dl'),
      aria2c: this.findBinary('aria2c')
    };
  }

  getEnv() {
    const dirs = [this.binDir, ...this.extraDirs].filter(Boolean);
    const sep = path.delimiter;
    return {
      ...process.env,
      PATH: dirs.join(sep) + sep + (process.env.PATH || ''),
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1'
    };
  }

  async _downloadToFile(url, destPath, onProgress) {
    const tmp = `${destPath}.tmp-${crypto.randomBytes(4).toString('hex')}`;
    const { res } = await httpRequest(url, { timeoutMs: 60000 });
    if (res.statusCode >= 400) {
      res.resume();
      throw new Error(`HTTP ${res.statusCode} while downloading ${path.basename(destPath)}`);
    }
    const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
    let received = 0;
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(tmp);
      res.on('data', (chunk) => {
        received += chunk.length;
        if (onProgress && total > 0) onProgress(Math.round((received / total) * 100));
      });
      res.on('error', reject);
      out.on('error', reject);
      out.on('finish', resolve);
      res.pipe(out);
    });
    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    } catch {}
    fs.renameSync(tmp, destPath);
    return destPath;
  }

  async _extractZipWindows(zipPath, outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    return new Promise((resolve, reject) => {
      // Use $env:... variables per Windows PowerShell safety rule
      const ps = spawn('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        'Expand-Archive -LiteralPath $env:OER_ZIP_SRC -DestinationPath $env:OER_ZIP_DST -Force'
      ], {
        windowsHide: true,
        env: { ...process.env, OER_ZIP_SRC: zipPath, OER_ZIP_DST: outDir }
      });
      let err = '';
      ps.stderr.on('data', (d) => { err += String(d); });
      ps.on('error', reject);
      ps.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(err.trim() || `Expand-Archive exit ${code}`));
      });
    });
  }

  _findFileRecursive(dir, targetNameLower) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const hit = this._findFileRecursive(full, targetNameLower);
        if (hit) return hit;
      } else if (entry.name.toLowerCase() === targetNameLower) {
        return full;
      }
    }
    return null;
  }

  async installTool(name, onProgress) {
    if (this._installing.has(name)) return this._installing.get(name);
    const task = this._installToolImpl(name, onProgress).finally(() => {
      this._installing.delete(name);
    });
    this._installing.set(name, task);
    return task;
  }

  async _installToolImpl(name, onProgress) {
    fs.mkdirSync(this.binDir, { recursive: true });

    if (name === 'yt-dlp') {
      const dest = path.join(this.binDir, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
      const url = process.platform === 'win32'
        ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
        : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';
      const staged = dest + '.new-' + crypto.randomUUID();
      try {
        await this._downloadToFile(url, staged, onProgress);
        if (process.platform !== 'win32') fs.chmodSync(staged, 0o755);
        fs.renameSync(staged,dest);
      } finally { try { fs.unlinkSync(staged); } catch {} }
      return dest;
    }

    if (name === 'gallery-dl') {
      const dest = path.join(this.binDir, 'gallery-dl.exe');
      const url = ['https:', '', 'github.com', 'gdl-org', 'builds', 'releases', 'latest', 'download', 'gallery-dl_windows.exe'].join('/');
      await this._downloadToFile(url, dest, onProgress);
      return dest;
    }

    if (name === 'ffmpeg') {
      const zipPath = path.join(os.tmpdir(), `oer-ffmpeg-${Date.now()}.zip`);
      const extractDir = path.join(os.tmpdir(), `oer-ffmpeg-ext-${Date.now()}`);
      try {
        const url = 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip';
        await this._downloadToFile(url, zipPath, onProgress);
        await this._extractZipWindows(zipPath, extractDir);
        const ff = this._findFileRecursive(extractDir, 'ffmpeg.exe');
        const fp = this._findFileRecursive(extractDir, 'ffprobe.exe');
        if (!ff) throw new Error('ffmpeg.exe not found in archive');
        fs.copyFileSync(ff, path.join(this.binDir, 'ffmpeg.exe'));
        if (fp) fs.copyFileSync(fp, path.join(this.binDir, 'ffprobe.exe'));
        return path.join(this.binDir, 'ffmpeg.exe');
      } finally {
        try { fs.rmSync(zipPath, { force: true }); } catch {}
        try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
      }
    }

    if (name === 'deno') {
      const zipPath = path.join(os.tmpdir(), `oer-deno-${Date.now()}.zip`);
      const extractDir = path.join(os.tmpdir(), `oer-deno-ext-${Date.now()}`);
      try {
        const url = 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip';
        await this._downloadToFile(url, zipPath, onProgress);
        await this._extractZipWindows(zipPath, extractDir);
        const denoExe = this._findFileRecursive(extractDir, 'deno.exe');
        if (!denoExe) throw new Error('deno.exe not found in archive');
        const dest = path.join(this.binDir, 'deno.exe');
        fs.copyFileSync(denoExe, dest);
        return dest;
      } finally {
        try { fs.rmSync(zipPath, { force: true }); } catch {}
        try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
      }
    }

    if (name === 'aria2c') {
      const zipPath = path.join(os.tmpdir(), `oer-aria2-${Date.now()}.zip`);
      const extractDir = path.join(os.tmpdir(), `oer-aria2-ext-${Date.now()}`);
      try {
        const url = 'https://github.com/aria2/aria2/releases/download/release-1.37.0/aria2-1.37.0-win-64bit-build1.zip';
        await this._downloadToFile(url, zipPath, onProgress);
        await this._extractZipWindows(zipPath, extractDir);
        const ariaExe = this._findFileRecursive(extractDir, 'aria2c.exe');
        if (!ariaExe) throw new Error('aria2c.exe not found in archive');
        const dest = path.join(this.binDir, 'aria2c.exe');
        fs.copyFileSync(ariaExe, dest);
        return dest;
      } finally {
        try { fs.rmSync(zipPath, { force: true }); } catch {}
        try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
      }
    }

    throw new Error(`Unknown tool: ${name}`);
  }
}

// Preserve signed URLs and playlist identity. Collapse only single YouTube videos.
function downloadKey(url, kind, opts = {}) {
  let source = url;
  if (kind === 'video' && !opts.downloadPlaylist) {
    let u;
    try { u = new URL(url); } catch { return null; }
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    const id = host === 'youtu.be' ? u.pathname.slice(1) :
      host === 'youtube.com' ? (u.pathname === '/watch' ? u.searchParams.get('v') :
        u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]) : null;
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) source = 'youtube:' + id;
  }
  const settings = Object.keys(opts).sort().map(k => [k, opts[k]]);
  return JSON.stringify([source, kind, settings]);
}

class DownloadEngine {
  constructor({ settingsGetter, toolManager, savedCookiesGetter, onUpdate, onComplete }) {
    this.getSettings = settingsGetter;
    this.tools = toolManager;
    this.getSavedCookies = savedCookiesGetter || (() => []);
    this.onUpdate = onUpdate || (() => {});
    this.onComplete = onComplete || (() => {});
    this.downloads = [];
    this.activeControllers = new Map();
  }

  _maxConcurrent() {
    const n = Number(this.getSettings().maxConcurrent) || 4;
    return Math.max(1, Math.min(10, n));
  }

  _canStartMore() {
    return this.activeControllers.size < this._maxConcurrent();
  }

  _pumpQueue() {
    if (!this._canStartMore()) return;
    const queued = this.downloads
      .filter((d) => d.state === 'queued' && !this.activeControllers.has(d.id))
      .reverse();
    for (const item of queued) {
      if (!this._canStartMore()) break;
      this._launchItem(item);
    }
  }

  loadHistory(saved) {
    if (!Array.isArray(saved)) return;
    this.downloads = saved.map((d) => {
      const fixedName = fixMojibakeUtf8(d.name);
      let fixedPath = d.filePath ? fixMojibakeUtf8(d.filePath) : '';
      if (fixedPath && !fs.existsSync(fixedPath) && d.targetDir && fs.existsSync(path.join(d.targetDir, fixedName))) {
        fixedPath = path.join(d.targetDir, fixedName);
      }
      return {
        ...d,
        name: fixedName,
        filePath: fixedPath,
        category: d.category || detectCategory(fixedName, d.kind),
        segments: Array.isArray(d.segments) ? d.segments : [],
        state: (d.state === 'downloading' || d.state === 'probing') ? 'paused' : d.state,
        speed: 0,
        eta: null,
        stage: '',
        log: d.log || ''
      };
    });
  }

  serializeHistory() {
    return this.downloads.slice(0, 250).map(({ cookies, ...rest }) => ({
      ...rest,
      log: String(rest.log || '').slice(-4000)
    }));
  }

  getTargetDir(category, kind) {
    const s = this.getSettings();
    const base = s.downloadDir;
    fs.mkdirSync(base, { recursive: true });
    if (s.organizeByCategory === false) return base;
    const lang = s.lang === 'en' ? 'en' : 'tr';
    if (kind === 'instagram') {
      const dir = path.join(base, 'Instagram');
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    }
    const folder = (CATEGORY_FOLDERS[lang] || CATEGORY_FOLDERS.tr)[category] || (lang === 'en' ? 'Other' : 'Diğer');
    const dir = path.join(base, folder);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  addDownload(req) {
    const rawUrl = normalizeUrl(req.url);
    if (!rawUrl || !isValidDownloadUrl(rawUrl)) {
      return { ok: false, error: this.getSettings().lang === 'tr' ? 'Geçersiz bağlantı (URL).' : 'Invalid URL.' };
    }

    const opts = req.options || {};
    const mode = opts.mode || req.kind || 'auto';
    let kind = 'file';
    if (isMagnetUrl(rawUrl) || isTorrentFilePath(rawUrl) || mode === 'torrent') {
      kind = 'torrent';
    } else if (isInstagramUrl(rawUrl) && mode !== 'file') {
      kind = 'instagram';
    } else if (isGalleryUrl(rawUrl) && (['image', 'images', 'photo', 'gallery'].includes(mode)
      || (mode === 'file' && !/\.(zip|rar|7z|exe|msi|dmg|pkg|iso|pdf|mp4|mkv|webm|mov|mp3|m4a|flac|wav|jpg|jpeg|png|gif|webp)(\?|#|$)/i.test(rawUrl)))) {
      kind = 'instagram'; // gallery-dl motoru
    } else if (['video', 'audio', 'mp3', 'wav', 'm4a', 'srt', 'subtitles', 'thumbnail'].includes(mode) || (mode === 'auto' && isSocialUrl(rawUrl))) {
      kind = 'video';
    }

    if (!req.isAppUpdate) {
      const key = downloadKey(rawUrl, kind, opts);
      const prior = this.downloads.find(d => !d.isAppUpdate && d.kind === kind &&
        (['queued','probing','downloading','paused'].includes(d.state) ||
          (d.state === 'completed' && d.filePath && fs.existsSync(d.filePath))) &&
        downloadKey(d.url, d.kind, d.options || {}) === key);
      if (prior) return { ok:true, duplicate:true, id:prior.id };
    }

    let fallbackName = req.filename || '';
    if (!fallbackName) {
      if (kind === 'torrent') {
        if (isTorrentFilePath(rawUrl)) {
          fallbackName = path.basename(rawUrl, '.torrent');
        } else {
          const dn = rawUrl.match(/[?&]dn=([^&]+)/i);
          fallbackName = dn ? decodeURIComponent(dn[1].replace(/\+/g, ' ')) : 'Torrent';
        }
      } else {
        try {
          const u = new URL(rawUrl);
          fallbackName = decodeURIComponent(path.basename(u.pathname)) || u.hostname;
        } catch {
          fallbackName = 'download';
        }
      }
    }

    const name = sanitizeFileName(fallbackName, kind === 'video' ? 'video' : 'download');
    const category = detectCategory(name, kind);
    const id = crypto.randomUUID();
    const targetDir = this.getTargetDir(category, kind);

    const item = {
      id,
      url: rawUrl,
      name,
      kind,
      category,
      state: 'queued',
      received: 0,
      total: 0,
      speed: 0,
      eta: null,
      supportsRanges: false,
      segments: [],
      referer: req.referer || '',
      userAgent: req.userAgent || '',
      cookieHeader: req.cookieHeader || '',
      cookies: req.cookies || [],
      options: opts,
      targetDir,
      partPath: path.join(targetDir, `.oer-${id}.part`),
      filePath: '',
      stage: '',
      log: '',
      error: '',
      isAppUpdate: !!req.isAppUpdate,
      expectedSha256: req.expectedSha256 || '',
      createdAt: Date.now()
    };

    this.downloads.unshift(item);
    this.onUpdate(true);

    if (this.getSettings().autoStart !== false || req.forceStart || req.isAppUpdate) {
      this.startItem(item, !!req.forceStart || !!req.isAppUpdate);
    }
    return { ok: true, id: item.id, item };
  }

  startItem(item, bypassQueue = false) {
    if (!item || this.activeControllers.has(item.id)) return;
    if (!bypassQueue && !this._canStartMore()) {
      item.state = 'queued';
      item.stage = this.getSettings().lang !== 'en' ? 'Sırada bekliyor…' : 'Waiting in queue…';
      this.onUpdate(true);
      return;
    }
    this._launchItem(item);
  }

  _launchItem(item) {
    if (!item || this.activeControllers.has(item.id)) return;
    if (item.kind === 'torrent') {
      this._startTorrentDownload(item);
    } else if (item.kind === 'instagram') {
      this._startInstagramDownload(item);
    } else if (item.kind === 'video') {
      this._startVideoDownload(item);
    } else {
      this._startHttpDownload(item);
    }
  }

  action(id, act) {
    const idx = this.downloads.findIndex((d) => d.id === id);
    if (idx === -1) return { ok: false, error: 'Not found' };
    const item = this.downloads[idx];
    const ctrl = this.activeControllers.get(id);

    if (act === 'pause') {
      item.state = 'paused';
      item.speed = 0;
      item.eta = null;
      if (ctrl) ctrl.abort();
    } else if (act === 'cancel') {
      item.state = 'cancelled';
      item.speed = 0;
      item.eta = null;
      if (ctrl) ctrl.abort();
      if (item.partPath && fs.existsSync(item.partPath)) {
        try { fs.unlinkSync(item.partPath); } catch {}
      }
    } else if (act === 'resume' || act === 'start') {
      item.error = '';
      this.startItem(item);
    } else if (act === 'remove' || act === 'deleteFile') {
      if (ctrl) ctrl.abort();
      if (item.partPath && fs.existsSync(item.partPath)) {
        try { fs.unlinkSync(item.partPath); } catch {}
      }
      if (act === 'deleteFile' && item.filePath && fs.existsSync(item.filePath)) {
        try { fs.unlinkSync(item.filePath); } catch {}
      }
      this.downloads.splice(idx, 1);
    }

    this.onUpdate(true);
    if (['pause', 'cancel', 'remove', 'deleteFile'].includes(act)) {
      setTimeout(() => this._pumpQueue(), 50);
    }
    return { ok: true, item };
  }

  pauseAll() {
    for (const d of this.downloads) {
      if (d.state === 'downloading' || d.state === 'probing' || d.state === 'queued') {
        this.action(d.id, 'pause');
      }
    }
  }

  resumeAll() {
    for (const d of this.downloads) {
      if (d.state === 'paused' || d.state === 'failed' || d.state === 'queued') {
        d.error = '';
        d.state = 'queued';
      }
    }
    this.onUpdate(true);
    this._pumpQueue();
  }

  clearFinished() {
    this.downloads = this.downloads.filter((d) => d.state !== 'completed' && d.state !== 'cancelled');
    this.onUpdate(true);
  }

  // ---------- Resumable Segmented HTTP/HTTPS Engine ----------
  async _probeHttp(url, headers, userAgent, signal) {
    let finalUrl = url;
    let total = 0;
    let acceptRanges = false;
    let serverName = '';

    try {
      const head = await httpRequest(url, { method: 'HEAD', headers, userAgent, signal, timeoutMs: 20000 });
      finalUrl = head.finalUrl;
      const code = head.res.statusCode || 0;
      if (code >= 200 && code < 400) {
        total = parseInt(head.res.headers['content-length'] || '0', 10) || 0;
        acceptRanges = String(head.res.headers['accept-ranges'] || '').toLowerCase().includes('bytes');
        serverName = parseContentDisposition(head.res.headers['content-disposition']);
      }
      head.res.resume();
    } catch {
      // Fallback to 1-byte Range GET probe
    }

    if (total <= 0) {
      try {
        const probe = await httpRequest(finalUrl, {
          method: 'GET',
          headers: { ...headers, Range: 'bytes=0-0' },
          userAgent,
          signal,
          timeoutMs: 20000
        });
        finalUrl = probe.finalUrl;
        const cr = String(probe.res.headers['content-range'] || '');
        const m = cr.match(/bytes\s+\d+-\d+\/(\d+)/i);
        if (probe.res.statusCode === 206 && m) {
          total = parseInt(m[1], 10) || 0;
          acceptRanges = true;
        } else if (probe.res.statusCode === 200 && probe.res.headers['content-length']) {
          total = parseInt(probe.res.headers['content-length'], 10) || 0;
        }
        if (!serverName) {
          serverName = parseContentDisposition(probe.res.headers['content-disposition']);
        }
        probe.res.destroy();
      } catch {
        // Proceed with direct single-stream GET
      }
    }

    return { finalUrl, total, acceptRanges, serverName };
  }

  async _startHttpDownload(item) {
    const ctrl = new AbortController();
    this.activeControllers.set(item.id, { abort: () => ctrl.abort(), kind: 'http' });
    const s = this.getSettings();
    const tr = s.lang !== 'en';

    item.state = 'probing';
    item.stage = tr ? 'Bağlanıyor…' : 'Connecting…';
    item.error = '';
    item.speed = 0;
    item.eta = null;
    this.onUpdate(true);

    const reqHeaders = {};
    if (item.referer) reqHeaders.Referer = item.referer;
    if (item.cookieHeader) reqHeaders.Cookie = item.cookieHeader;

    let speedTimer = null;
    try {
      const canResumeExisting =
        item.supportsRanges &&
        item.total > 0 &&
        Array.isArray(item.segments) &&
        item.segments.length > 0 &&
        item.partPath &&
        fs.existsSync(item.partPath);

      let finalUrl = item.finalUrl || item.url;
      if (!canResumeExisting) {
        const probe = await this._probeHttp(item.url, reqHeaders, item.userAgent, ctrl.signal);
        finalUrl = probe.finalUrl;
        item.finalUrl = finalUrl;
        item.total = probe.total;
        item.supportsRanges = probe.acceptRanges;

        if (probe.serverName) {
          item.name = sanitizeFileName(probe.serverName, item.name);
        } else if (!item.name || item.name === 'download' || item.name === 'download.bin') {
          try {
            const urlBase = decodeURIComponent(path.basename(new URL(finalUrl).pathname));
            if (urlBase) item.name = sanitizeFileName(urlBase, 'download.bin');
          } catch {}
        }

        item.category = detectCategory(item.name, item.kind);
        item.targetDir = this.getTargetDir(item.category, item.kind);
        item.partPath = path.join(item.targetDir, `.oer-${item.id}.part`);
        item.received = 0;
        item.segments = [];
      }

      fs.mkdirSync(item.targetDir, { recursive: true });
      item.state = 'downloading';
      item.stage = tr ? 'Veri alınıyor…' : 'Receiving data…';
      this.onUpdate(true);

      let lastBytes = item.received;
      let lastTick = Date.now();
      speedTimer = setInterval(() => {
        const now = Date.now();
        const dt = (now - lastTick) / 1000;
        if (dt >= 0.25) {
          const delta = Math.max(0, item.received - lastBytes);
          item.speed = Math.round(delta / dt);
          item.eta = (item.total > 0 && item.speed > 0)
            ? Math.max(0, Math.round((item.total - item.received) / item.speed))
            : null;
          lastBytes = item.received;
          lastTick = now;
          this.onUpdate(false);
        }
      }, 450);

      const segCount = (item.supportsRanges && item.total > 1024 * 1024)
        ? Math.max(1, Math.min(16, Number(s.segmentCount) || 8))
        : 1;

      if (segCount === 1) {
        await this._downloadSingleStream(item, finalUrl, reqHeaders, ctrl.signal);
      } else {
        const fellBack = await this._downloadMultiSegment(item, finalUrl, reqHeaders, segCount, ctrl.signal);
        if (fellBack) {
          item.supportsRanges = false;
          item.segments = [];
          item.received = 0;
          await this._downloadSingleStream(item, finalUrl, reqHeaders, ctrl.signal);
        }
      }

      clearInterval(speedTimer);
      speedTimer = null;

      // Move .part to final unique path
      const finalPath = uniqueFilePath(item.targetDir, item.name);
      fs.renameSync(item.partPath, finalPath);
      item.filePath = finalPath;
      item.name = path.basename(finalPath);
      item.state = 'completed';
      item.stage = '';
      item.speed = 0;
      item.eta = 0;
      if (item.total > 0) item.received = item.total;
      else item.total = item.received;

      this.onUpdate(true);
      this.onComplete(item);
    } catch (err) {
      if (speedTimer) clearInterval(speedTimer);
      if (ctrl.signal.aborted) {
        if (item.state !== 'cancelled') item.state = 'paused';
      } else {
        item.state = 'failed';
        item.error = err.message || String(err);
      }
      item.speed = 0;
      item.eta = null;
      item.stage = '';
      this.onUpdate(true);
    } finally {
      this.activeControllers.delete(item.id);
      this._pumpQueue();
    }
  }

  async _downloadSingleStream(item, finalUrl, reqHeaders, signal) {
    let attempt = 0;
    while (attempt < 4) {
      attempt += 1;
      try {
        const existingSize = (item.supportsRanges && fs.existsSync(item.partPath))
          ? fs.statSync(item.partPath).size
          : 0;
        const headers = { ...reqHeaders };
        if (existingSize > 0) headers.Range = `bytes=${existingSize}-`;

        const { res } = await httpRequest(finalUrl, {
          method: 'GET',
          headers,
          userAgent: item.userAgent,
          signal,
          timeoutMs: 45000
        });

        if (res.statusCode >= 400) {
          res.resume();
          throw new Error(`HTTP ${res.statusCode}`);
        }

        const isAppend = res.statusCode === 206 && existingSize > 0;
        if (!isAppend) item.received = 0;
        else item.received = existingSize;

        if (!item.total && res.headers['content-length']) {
          const cl = parseInt(res.headers['content-length'], 10) || 0;
          item.total = isAppend ? existingSize + cl : cl;
        }

        item.segments = [{ start: 0, end: Math.max(0, item.total - 1), received: item.received, state: 'downloading' }];

        await new Promise((resolve, reject) => {
          const out = fs.createWriteStream(item.partPath, { flags: isAppend ? 'a' : 'w' });
          let winStart = Date.now();
          let winBytes = 0;

          const onAbort = () => {
            res.destroy();
            out.destroy();
            reject(new Error('Aborted'));
          };
          signal.addEventListener('abort', onAbort, { once: true });

          res.on('data', (chunk) => {
            item.received += chunk.length;
            if (item.segments[0]) item.segments[0].received = item.received;
            const limitKB = Number(this.getSettings().speedLimitKBps) || 0;
            if (limitKB > 0) {
              winBytes += chunk.length;
              const elapsed = (Date.now() - winStart) / 1000;
              const expected = winBytes / (limitKB * 1024);
              if (expected > elapsed) {
                res.pause();
                setTimeout(() => { if (!signal.aborted) res.resume(); }, Math.min(800, Math.round((expected - elapsed) * 1000)));
              }
              if (elapsed >= 1) { winStart = Date.now(); winBytes = 0; }
            }
          });
          res.on('error', reject);
          out.on('error', reject);
          out.on('finish', () => {
            signal.removeEventListener('abort', onAbort);
            if (item.segments[0]) item.segments[0].state = 'done';
            resolve();
          });
          res.pipe(out);
        });
        return;
      } catch (err) {
        if (signal.aborted || attempt >= 4 || /^HTTP 4(01|03|04|10)/.test(err.message)) {
          throw err;
        }
        await sleep(attempt * 1200, signal);
      }
    }
  }

  async _downloadMultiSegment(item, finalUrl, reqHeaders, segCount, signal) {
    if (!Array.isArray(item.segments) || item.segments.length === 0) {
      const chunkSize = Math.ceil(item.total / segCount);
      item.segments = [];
      for (let i = 0; i < segCount; i += 1) {
        const start = i * chunkSize;
        const end = Math.min(item.total - 1, start + chunkSize - 1);
        if (start <= end) {
          item.segments.push({ start, end, received: 0, state: 'queued' });
        }
      }
    }

    const fileExists = fs.existsSync(item.partPath);
    const fh = await fsp.open(item.partPath, fileExists ? 'r+' : 'w+');
    let fallbackToSingle = false;
    const innerCtrl = new AbortController();
    const onOuterAbort = () => innerCtrl.abort();
    signal.addEventListener('abort', onOuterAbort, { once: true });

    try {
      if (!fileExists) {
        await fh.truncate(item.total);
      }

      const runSegment = async (seg) => {
        const segLen = seg.end - seg.start + 1;
        if (seg.received >= segLen) {
          seg.state = 'done';
          return;
        }

        let attempt = 0;
        while (attempt < 4) {
          attempt += 1;
          if (innerCtrl.signal.aborted) throw new Error('Aborted');
          seg.state = 'downloading';
          const rangeStart = seg.start + seg.received;
          try {
            const { res } = await httpRequest(finalUrl, {
              method: 'GET',
              headers: { ...reqHeaders, Range: `bytes=${rangeStart}-${seg.end}` },
              userAgent: item.userAgent,
              signal: innerCtrl.signal,
              timeoutMs: 45000
            });

            if (res.statusCode === 200) {
              // Server ignored Range header! Signal fallback to single stream cleanly.
              res.destroy();
              fallbackToSingle = true;
              innerCtrl.abort();
              return;
            }
            if (res.statusCode !== 206) {
              res.resume();
              throw new Error(`HTTP ${res.statusCode}`);
            }

            let offset = rangeStart;
            let winStart = Date.now();
            let winBytes = 0;

            for await (const chunk of res) {
              if (innerCtrl.signal.aborted) throw new Error('Aborted');
              const remaining = (seg.end - offset) + 1;
              if (remaining <= 0) break;
              const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
              await fh.write(slice, 0, slice.length, offset);
              offset += slice.length;
              seg.received += slice.length;
              item.received = item.segments.reduce((sum, x) => sum + x.received, 0);

              const limitKB = Number(this.getSettings().speedLimitKBps) || 0;
              if (limitKB > 0) {
                const perSegBps = (limitKB * 1024) / Math.max(1, item.segments.length);
                winBytes += slice.length;
                const elapsed = (Date.now() - winStart) / 1000;
                const expected = winBytes / perSegBps;
                if (expected > elapsed) {
                  await sleep(Math.min(800, Math.round((expected - elapsed) * 1000)), innerCtrl.signal);
                }
                if (elapsed >= 1) { winStart = Date.now(); winBytes = 0; }
              }
            }

            if (seg.received >= segLen) {
              seg.state = 'done';
              return;
            }
            throw new Error('Incomplete segment');
          } catch (err) {
            if (fallbackToSingle) return;
            if (innerCtrl.signal.aborted || attempt >= 4 || /^HTTP 4(01|03|04|10)/.test(err.message)) {
              seg.state = 'error';
              throw err;
            }
            await sleep(attempt * 1500, innerCtrl.signal);
          }
        }
      };

      await Promise.all(item.segments.map((seg) => runSegment(seg)));
      return fallbackToSingle;
    } finally {
      signal.removeEventListener('abort', onOuterAbort);
      await fh.close().catch(() => {});
    }
  }

  // ---------- Video / YouTube / Social Media Engine (yt-dlp + ffmpeg + deno) ----------
  async _ensureToolForItem(item, toolName, trLabel, enLabel) {
    let bin = this.tools.findBinary(toolName);
    if (bin) return bin;
    const tr = this.getSettings().lang !== 'en';
    item.state = 'probing';
    item.stage = tr ? `${trLabel} hazırlanıyor…` : `Installing ${enLabel}…`;
    this.onUpdate(true);
    bin = await this.tools.installTool(toolName, (pct) => {
      item.stage = tr ? `${trLabel} indiriliyor (${pct}%)…` : `Downloading ${enLabel} (${pct}%)…`;
      this.onUpdate(false);
    });
    return bin;
  }

  async _startVideoDownload(item) {
    const s = this.getSettings();
    const tr = s.lang !== 'en';
    const opts = item.options || {};
    const mode = opts.mode || 'video';
    const needsFfmpeg = ['video', 'audio', 'mp3', 'wav', 'm4a'].includes(mode) || !!(opts.trimStart || opts.trimEnd);

    let ytdlp;
    let ffmpeg = this.tools.findBinary('ffmpeg');
    let deno = this.tools.findBinary('deno');

    try {
      ytdlp = await this._ensureToolForItem(item, 'yt-dlp', 'yt-dlp motoru', 'yt-dlp engine');
      if (needsFfmpeg && !ffmpeg) {
        ffmpeg = await this._ensureToolForItem(item, 'ffmpeg', 'FFmpeg', 'FFmpeg');
      }
      if (isYouTubeUrl(item.url) && !deno && process.platform === 'win32') {
        try {
          deno = await this._ensureToolForItem(item, 'deno', 'Deno JS motoru', 'Deno JS runtime');
        } catch (e) {
          item.log += `[warn] deno install skipped: ${e.message}\n`;
        }
      }
    } catch (err) {
      item.state = 'failed';
      item.error = tr
        ? `Video motoru indirilemedi: ${err.message}`
        : `Could not install video engine: ${err.message}`;
      item.stage = '';
      this.onUpdate(true);
      return;
    }

    const tStart = normalizeTimestamp(opts.trimStart);
    const tEnd = normalizeTimestamp(opts.trimEnd);
    const hasTrim = !!(tStart || tEnd);
    if (!validRange(opts.trimStart, opts.trimEnd)) {
      item.state = 'failed';
      item.error = tr ? 'Geçersiz zaman aralığı.' : 'Invalid time range.';
      item.stage = '';
      this.onUpdate(true);
      this._pumpQueue();
      return;
    }
    const metadata = (mode === 'thumbnail' || opts.thumbnailOnly) ? /\.(jpg|jpeg|webp|png)$/i :
      (['srt','subtitles'].includes(mode) || opts.subtitlesOnly) ? /\.(srt|vtt|ass|ttml)$/i : null;

    const effectiveCookies = (Array.isArray(item.cookies) && item.cookies.length) ? item.cookies : this.getSavedCookies();
    const cookieFile = writeCookiesTxt(effectiveCookies);
    const requestedHeight = parseInt(opts.quality || opts.maxHeight || s.videoMaxHeight || '0', 10) || 0;

    let detectedVcodec = '';
    let detectedAcodec = '';

    const runAttempt = (useCookies, noKeyframeCuts = false, forceIpv4ClearCache = false) => new Promise((resolve) => {
      const startedAt = Date.now();
      item.state = 'downloading';
      item.stage = tr ? 'Video bilgisi alınıyor…' : 'Fetching video info…';
      item.error = '';
      item.speed = 0;
      this.onUpdate(true);

      const audioFmt = opts.audioFormat || (['mp3', 'wav', 'm4a'].includes(mode) ? mode : '');
      const isAudio = mode === 'audio' || !!audioFmt || !!opts.audioOnly;
      const cat = isAudio ? 'music' : (mode === 'srt' || mode === 'subtitles' ? 'document' : (mode === 'thumbnail' ? 'image' : 'video'));
      const outDir = this.getTargetDir(cat, 'file');
      item.targetDir = outDir;
      fs.mkdirSync(outDir, { recursive: true });

      const args = [
        '--newline',
        '--progress',
        '--no-simulate',
        '--no-mtime',
        '--encoding', 'utf-8',
        '--print', 'before_dl:OER_FMT:%(height)s|%(vcodec)s|%(acodec)s',
        '--print', 'after_move:OER_FINAL_PATH:%(filepath)s',
        '--retries', '10',
        '--fragment-retries', '10',
        '-o', path.join(outDir, '%(title).140B [%(id)s].%(ext)s')
      ];
      let reported = '';
      item.filePath = '';
      if (metadata) args.push('--print','before_dl:OER_FINAL_PATH:%(filename)s');
      if (forceIpv4ClearCache) {
        args.push('-4', '--rm-cache-dir');
      }
      if (!hasTrim) {
        args.push('-N', String(Math.max(4, Math.min(16, Number(s.segmentCount) || 8))));
      }

      // #13: Tarayıcı kimliği ve sayfa adresi (referer) gönderilir; 403 ve format düşmesi azalır
      args.push('--user-agent', item.userAgent || BROWSER_UA);
      if (item.referer || opts.referer) args.push('--referer', String(item.referer || opts.referer));
      if (ffmpeg) args.push('--ffmpeg-location', path.dirname(ffmpeg));
      if (deno) args.push('--js-runtimes', `deno:${deno}`, '--remote-components', 'ejs:github');
      if (useCookies && cookieFile) args.push('--cookies', cookieFile);
      if (Number(s.speedLimitKBps) > 0) args.push('--limit-rate', `${Number(s.speedLimitKBps)}K`);

      if (!opts.downloadPlaylist) {
        args.push('--no-playlist');
      } else if (opts.playlistItems) {
        args.push('--playlist-items', String(opts.playlistItems).trim());
      }

      if (isAudio) {
        const fmt = ['mp3', 'wav', 'm4a'].includes(audioFmt) ? audioFmt : 'mp3';
        args.push('-f', 'ba/b', '-x', '--audio-format', fmt, '--audio-quality', '0');
        if (fmt === 'wav') args.push('--postprocessor-args', 'ExtractAudio:-ar 48000'); // #13: kurgu standardı 48 kHz
      } else if (mode === 'srt' || mode === 'subtitles' || opts.subtitlesOnly) {
        const langs = String(opts.subtitleLangs || s.subtitleLanguages || 'tr,en').trim() || 'tr,en';
        args.push('--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', langs, '--convert-subs', 'srt', '--ignore-errors');
      } else if (mode === 'thumbnail' || opts.thumbnailOnly) {
        args.push('--skip-download', '--write-thumbnail', '--convert-thumbnails', 'jpg');
      } else {
        const q = opts.quality || (opts.maxHeight ? String(opts.maxHeight) : (s.videoMaxHeight ? String(s.videoMaxHeight) : 'best'));
        const container = s.videoContainer || 'mp4';
        if (q !== 'best' && q !== '0' && /^\d+$/.test(String(q))) {
          args.push('-f', `bv*[height<=${q}]+ba/b[height<=${q}]`);
        } else {
          args.push('-f', 'bv*+ba/best');
        }
        if (container === 'mp4') {
          args.push('-S', 'res,fps,vcodec:h264,acodec:aac,ext:mp4:m4a', '--merge-output-format', 'mp4');
        } else if (container && container !== 'original') {
          args.push('-S', 'res,fps', '--merge-output-format', container);
        }
        if (opts.includeSubtitles || s.embedSubtitles) {
          const langs = String(opts.subtitleLangs || s.subtitleLanguages || 'tr,en').trim() || 'tr,en';
          args.push('--write-subs', '--write-auto-subs', '--sub-langs', langs, '--convert-subs', 'srt');
          if (s.embedSubtitles && container !== 'original') args.push('--embed-subs'); // #13: ayar artık geçiriliyor
        }
      }

      if (hasTrim) {
        args.push('--download-sections', `*${tStart || '00:00:00'}-${tEnd || 'inf'}`);
        if (!noKeyframeCuts) args.push('--force-keyframes-at-cuts');
      }
      args.push(item.url);

      const proc = spawn(ytdlp, args, { windowsHide: true, env: this.tools.getEnv() });
      this.activeControllers.set(item.id, { abort: () => killTree(proc), kind: 'ytdlp' });

      let stderrBuf = '';
      const parseLine = (line) => {
        if (!line.trim()) return;
        item.log = (item.log + line + '\n').slice(-6000);

        if (line.startsWith('OER_FMT:')) {
          const parts = line.slice('OER_FMT:'.length).split('|');
          const actualH = parseInt(parts[0], 10) || 0;
          const vc = (parts[1] || '').trim().toLowerCase();
          const ac = (parts[2] || '').trim().toLowerCase();
          if (vc && vc !== 'none' && vc !== 'na') detectedVcodec = vc;
          if (ac && ac !== 'none' && ac !== 'na') detectedAcodec = ac;
          if (requestedHeight >= 1080 && actualH > 0 && actualH < requestedHeight) {
            item.log += `[warn] ${tr ? `İstenen kalite ${requestedHeight}p ancak sunucu ${actualH}p verdi` : `Requested ${requestedHeight}p but source only provided ${actualH}p`}\n`;
          }
          return;
        }

        const finalPrintMatch = line.match(/^OER_FINAL_PATH:(.+)$/);
        if (finalPrintMatch) {
          reported = finalPrintMatch[1].trim().replace(/^"|"$/g, '');
          return;
        }

        const destMatch = line.match(/Destination:\s+(.+)$/i)
          || line.match(/Merging formats into\s+"([^"]+)"/i)
          || line.match(/\[ExtractAudio\]\s+Destination:\s+(.+)$/i)
          || line.match(/Writing video thumbnail.+to:\s+(.+)$/i);
        if (destMatch) {
          const dest = path.resolve(destMatch[1].trim().replace(/^"|"$/g, ''));
          const isIntermediateStream = /\.f\d+\.[^.]+$/i.test(dest);
          if (!isIntermediateStream) {
            item.name = path.basename(dest);
            item.category = detectCategory(item.name, 'file');
          }
          if (/\.f\d+.*\.(m4a|webm|opus|mp3)$/i.test(dest)) {
            item.stage = tr ? 'Ses indiriliyor…' : 'Downloading audio…';
          } else if (/Merging formats/i.test(line)) {
            item.stage = tr ? 'Birleştiriliyor (FFmpeg)…' : 'Merging (FFmpeg)…';
          } else {
            item.stage = tr ? 'Video indiriliyor…' : 'Downloading video…';
          }
        }

        const pctMatch = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*([\d.]+)\s*(KiB|MiB|GiB|KB|MB|GB)/i)
          || line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (pctMatch) {
          const pct = parseFloat(pctMatch[1]);
          if (pctMatch[2] && pctMatch[3]) {
            const val = parseFloat(pctMatch[2]);
            const u = pctMatch[3].toUpperCase();
            const mult = u.startsWith('G') ? 1024 ** 3 : u.startsWith('M') ? 1024 ** 2 : 1024;
            item.total = Math.round(val * mult);
            item.sizeUnknown = false;
            item.received = Math.round((pct / 100) * item.total);
          } else {
            item.total = 1000;
            item.sizeUnknown = true; // #18: yalnızca yüzde bilinir; arayüz "1000 B" göstermez
            item.received = Math.round(pct * 10);
          }
        }

        const speedMatch = line.match(/at\s+([\d.]+)\s*(KiB|MiB|GiB|KB|MB|GB)\/s/i);
        if (speedMatch) {
          const val = parseFloat(speedMatch[1]);
          const u = speedMatch[2].toUpperCase();
          const mult = u.startsWith('G') ? 1024 ** 3 : u.startsWith('M') ? 1024 ** 2 : 1024;
          item.speed = Math.round(val * mult);
        }

        this.onUpdate(false);
      };

      let pending = '';
      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', chunk => {
        const lines = (pending+chunk).split(/[\r\n]/);
        pending = lines.pop();
        lines.forEach(parseLine);
      });
      proc.stdout.on('end', () => { if (pending) parseLine(pending); });
      proc.stderr.on('data', (d) => {
        const text = String(d);
        stderrBuf += text;
        text.split(/\r?\n/).forEach(parseLine);
      });
      proc.on('error', (err) => {
        resolve({ code: -1, stderr: err.message, outDir, startedAt });
      });
      proc.on('close', (code) => {
        this.activeControllers.delete(item.id);
        resolve({ code, stderr: stderrBuf, outDir, startedAt, reported });
      });
    });

    let res = await runAttempt(!!cookieFile, false, false);

    // YouTube signed-in cookie fallback (same as macOS VideoDownloader.swift)
    if (res.code !== 0 && cookieFile && isYouTubeUrl(item.url) &&
      /page needs to be reloaded|sign in to confirm/i.test(res.stderr) &&
      item.state !== 'paused' && item.state !== 'cancelled') {
      item.log += '\n[info] Retrying YouTube without cookies…\n';
      res = await runAttempt(false, false, false);
    }

    // YouTube HTTP 403 fallback: clear yt-dlp cache and force IPv4
    if (res.code !== 0 && /HTTP Error 403|403: Forbidden/i.test(res.stderr) &&
      item.state !== 'paused' && item.state !== 'cancelled') {
      item.log += '\n[info] Retrying with IPv4 (-4) and cleared cache (--rm-cache-dir)…\n';
      if (isYouTubeUrl(item.url) && s.autoUpdateYtDlp !== false && this.tools.binDir &&
          path.dirname(ytdlp) === this.tools.binDir && (() => { try { return Date.now() - fs.statSync(ytdlp).mtimeMs > 86400000; } catch { return true; } })()) {
        try { ytdlp = await this.tools.installTool('yt-dlp'); }
        catch (e) { item.log += '[OER] yt-dlp update failed: '+e.message+'\n'; }
      }
      if (!['paused','cancelled'].includes(item.state)) res = await runAttempt(false, false, true);
    }

    // Trim fallback without --force-keyframes-at-cuts
    if (res.code !== 0 && hasTrim && item.state !== 'paused' && item.state !== 'cancelled') {
      item.log += '\n[info] Retrying trim without --force-keyframes-at-cuts…\n';
      const was403 = /403/.test(res.stderr);
      res = await runAttempt(!was403 && !!cookieFile, true, was403);
    }

    if (cookieFile) { try { fs.unlinkSync(cookieFile); } catch {} }
    item.speed = 0;
    item.eta = null;
    item.stage = '';

    if (['paused','cancelled'].includes(item.state)) { this._pumpQueue(); return; }
    const failOutput = msg => {
      item.state = 'failed';
      item.stage = '';
      item.error = msg;
      this.onUpdate(true);
      this._pumpQueue();
    };
    if (res.code === 0) {
      item.targetDir = res.outDir;
      item.filePath = verifiedOutput(res.reported,res.outDir,metadata);
      if (!item.filePath) return failOutput(tr ? 'Çıktı dosyası doğrulanamadı.' : 'Missing output file.');
      item.name = path.basename(item.filePath);
      item.category = detectCategory(item.name,'file');

      // Inspect merged MP4 directly with ffmpeg -i so VP9/AV1/Opus are always caught and converted to H.264 + AAC
      if (ffmpeg && item.filePath && /\.mp4$/i.test(item.filePath) && fs.existsSync(item.filePath)) {
        const probed = await new Promise((resolve) => {
          let out = '';
          const p = spawn(ffmpeg, ['-hide_banner', '-i', item.filePath], { windowsHide: true, env: this.tools.getEnv() });
          p.stderr.on('data', (d) => { out += String(d); });
          p.on('error', () => resolve({ badV: false, badA: false, durationSec: 0 }));
          p.on('close', () => {
            const low = out.toLowerCase();
            const badV = /stream #.*video:\s*(vp9|vp8|av1|av01)/i.test(low);
            const badA = /stream #.*audio:\s*(opus|vorbis|flac)/i.test(low);
            let durationSec = 0;
            const dm = low.match(/duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
            if (dm) durationSec = parseInt(dm[1], 10) * 3600 + parseInt(dm[2], 10) * 60 + parseFloat(dm[3]);
            resolve({ badV, badA, durationSec });
          });
        });
        const badV = probed.badV || (detectedVcodec && /^(vp8|vp9|vp09|av01|av1)/.test(detectedVcodec));
        const badA = probed.badA || (detectedAcodec && /(opus|vorbis|flac)/.test(detectedAcodec));
        if (badV || badA) {
          item.stage = tr ? 'H.264 MP4\'e dönüştürülüyor (%0)…' : 'Converting to H.264 MP4 (0%)…';
          item.log += `[OER] MP4 uyumluluğu (${detectedVcodec || 'vp9/av1'}/${detectedAcodec || 'aac/opus'} -> H.264/AAC) dönüştürülüyor…\n`;
          this.onUpdate(true);
          const tmpOut = path.join(path.dirname(item.filePath), `.oer_compat_${crypto.randomBytes(4).toString('hex')}.mp4`);
          const audioArgs = badA ? ['-c:a', 'aac', '-b:a', '192k'] : ['-c:a', 'copy'];
          const ffArgs = ['-y', '-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-i', item.filePath, '-map', '0:v:0?', '-map', '0:a:0?'];
          if (!badV && badA) {
            ffArgs.push('-c:v', 'copy', ...audioArgs);
          } else {
            ffArgs.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-tag:v', 'avc1', ...audioArgs);
          }
          ffArgs.push('-movflags', '+faststart', tmpOut);
          const totalUs = probed.durationSec > 0 ? probed.durationSec * 1e6 : 0;
          const convOk = await new Promise((resolve) => {
            const p = spawn(ffmpeg, ffArgs, { windowsHide: true, env: this.tools.getEnv() });
            this.activeControllers.set(item.id, { abort: () => { try { p.kill(); } catch {} }, kind: 'ffmpeg' });
            let lastPct = -1;
            p.stderr.resume();
            p.stdout.on('data', (d) => {
              if (!totalUs) return;
              for (const l of String(d).split(/\r?\n/)) {
                if (l.startsWith('out_time_us=')) {
                  const us = parseFloat(l.slice('out_time_us='.length)) || 0;
                  const pct = Math.max(0, Math.min(99, Math.floor((us / totalUs) * 100)));
                  if (pct !== lastPct) {
                    lastPct = pct;
                    item.stage = tr ? `H.264 MP4'e dönüştürülüyor (%${pct})…` : `Converting to H.264 MP4 (${pct}%)…`;
                    this.onUpdate(false);
                  }
                }
              }
            });
            p.on('error', () => { this.activeControllers.delete(item.id); resolve(false); });
            p.on('close', (code) => {
              this.activeControllers.delete(item.id);
              resolve(code === 0 && fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 1024);
            });
          });
          if (item.state === 'cancelled' || item.state === 'paused') {
            try { fs.unlinkSync(tmpOut); } catch {}
            this._pumpQueue();
            return;
          }
          try {
            if (!convOk) throw new Error('FFmpeg');
            renameWithRetrySync(tmpOut, item.filePath); // #17: Defender/Explorer kilidine karşı yeniden deneme
            item.log += '[OER] MP4 uyumluluğu tamamlandı (H.264/AAC).\n';
          } catch (e) {
            try { fs.unlinkSync(tmpOut); } catch {}
            return failOutput((tr ? 'Orijinal korundu. MP4 dönüşüm hatası: ' : 'Original retained. Conversion error: ')+e.message);
          }
          item.stage = '';
        }
      }
      const output = fs.statSync(item.filePath,{throwIfNoEntry:false});
      if (!output?.isFile() || !output.size) return failOutput('Missing output file');
      item.state = 'completed';
      item.total = item.received = output.size;
      this.onUpdate(true);
      this.onComplete(item);
    } else if (item.state !== 'paused' && item.state !== 'cancelled') {
      item.state = 'failed';
      item.error = (res.stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ') || `yt-dlp exit ${res.code}`).slice(0, 280);
      this.onUpdate(true);
    }
    this._pumpQueue();
  }

  // ---------- Instagram Engine (gallery-dl for photos/carousels/profiles, yt-dlp for reels) ----------
  async _startInstagramDownload(item) {
    const mode = (item.options && item.options.instagramMode) || 'auto';
    const isReelUrl = /\/(reel|reels|tv)\//i.test(item.url);
    if (mode === 'reel' || (mode === 'auto' && isReelUrl)) {
      return this._startVideoDownload(item);
    }

    const tr = this.getSettings().lang !== 'en';
    let galleryDl;
    try {
      galleryDl = await this._ensureToolForItem(item, 'gallery-dl', 'Instagram motoru (gallery-dl)', 'Instagram engine (gallery-dl)');
    } catch {
      return this._startVideoDownload(item);
    }

    const outDir = this.getTargetDir('image', 'instagram');
    item.targetDir = outDir;
    fs.mkdirSync(outDir, { recursive: true });
    const effectiveCookies = (Array.isArray(item.cookies) && item.cookies.length) ? item.cookies : this.getSavedCookies();
    const cookieFile = writeCookiesTxt(effectiveCookies);
    const args = ['-d', outDir];
    if (cookieFile) args.push('--cookies', cookieFile);
    args.push(item.url);

    item.state = 'downloading';
    item.stage = tr ? 'Instagram indiriliyor…' : 'Downloading Instagram…';
    this.onUpdate(true);

    const proc = spawn(galleryDl, args, { windowsHide: true, env: this.tools.getEnv() });
    this.activeControllers.set(item.id, { abort: () => killTree(proc), kind: 'gallery-dl' });

    let stderrBuf = '';
    let count = 0;
    proc.stdout.on('data', (d) => {
      for (const line of String(d).split(/\r?\n/)) {
        const l = line.trim();
        if (!l) continue;
        item.log = (item.log + l + '\n').slice(-6000);
        if (fs.existsSync(l)) {
          count += 1;
          item.filePath = path.resolve(l);
          item.name = path.basename(l);
          item.stage = tr ? `${count} öğe indirildi…` : `${count} items downloaded…`;
          this.onUpdate(false);
        }
      }
    });
    proc.stderr.on('data', (d) => { stderrBuf += String(d); });

    proc.on('close', (code) => {
      this.activeControllers.delete(item.id);
      if (cookieFile) { try { fs.unlinkSync(cookieFile); } catch {} }
      item.speed = 0;
      item.stage = '';
      if (['paused','cancelled'].includes(item.state)) { this._pumpQueue(); return; }
      if (code === 0 && count && verifiedOutput(item.filePath,outDir,null)) {
        item.state = 'completed';
        item.total = fs.statSync(item.filePath).size;
        item.received = item.total;
        this.onUpdate(true);
        this.onComplete(item);
        this._pumpQueue();
      } else if (item.state !== 'paused' && item.state !== 'cancelled') {
        // Fallback to yt-dlp if gallery-dl fails (e.g. reel without /reel/ path)
        this._startVideoDownload(item);
      } else {
        this._pumpQueue();
      }
    });
  }

  // ---------- Magnet / Torrent Engine (aria2c) ----------
  async _startTorrentDownload(item) {
    const tr = this.getSettings().lang !== 'en';
    let aria2c;
    try {
      aria2c = await this._ensureToolForItem(item, 'aria2c', 'Torrent motoru (aria2c)', 'Torrent engine (aria2c)');
    } catch (err) {
      item.state = 'failed';
      item.error = tr
        ? `aria2c.exe kurulamadı: ${err.message}`
        : `Could not install aria2c.exe: ${err.message}`;
      this.onUpdate(true);
      return;
    }

    const outDir = path.join(this.getSettings().downloadDir, `Torrent-${item.id.slice(0, 8)}`);
    fs.mkdirSync(outDir, { recursive: true });
    item.targetDir = outDir;
    item.filePath = outDir;
    item.state = 'downloading';
    item.stage = tr ? 'Eşlere bağlanılıyor (aria2c)…' : 'Connecting to peers (aria2c)…';
    this.onUpdate(true);

    const args = ['--dir', outDir, '--seed-time=0', '--summary-interval=1', '--console-log-level=notice', item.url];
    const proc = spawn(aria2c, args, { windowsHide: true, env: this.tools.getEnv() });
    this.activeControllers.set(item.id, { abort: () => killTree(proc), kind: 'aria2c' });

    let stderrBuf = '';
    const parse = (line) => {
      if (!line.trim()) return;
      item.log = (item.log + line + '\n').slice(-6000);
      const pct = line.match(/\((\d+)%\)/);
      if (pct) {
        item.total = 1000;
        item.sizeUnknown = true;
        item.received = parseInt(pct[1], 10) * 10;
      }
      const dl = line.match(/DL:([\d.]+)(KiB|MiB|GiB|B)/i);
      if (dl) {
        const v = parseFloat(dl[1]);
        const u = dl[2].toUpperCase();
        const m = u.startsWith('G') ? 1024 ** 3 : u.startsWith('M') ? 1024 ** 2 : u.startsWith('K') ? 1024 : 1;
        item.speed = Math.round(v * m);
      }
      this.onUpdate(false);
    };

    proc.stdout.on('data', (d) => String(d).split(/\r?\n/).forEach(parse));
    proc.stderr.on('data', (d) => { stderrBuf += String(d); });
    proc.on('close', (code) => {
      this.activeControllers.delete(item.id);
      item.speed = 0;
      item.stage = '';
      if (code === 0) {
        item.state = 'completed';
        // #18: Tamamlanınca gerçek dosya boyutu okunur
        try {
          const st = item.filePath && fs.statSync(item.filePath);
          if (st && st.size > 0) { item.total = st.size; item.sizeUnknown = false; }
        } catch {}
        item.total = item.total || 1000;
        item.received = item.total;
        this.onUpdate(true);
        this.onComplete(item);
      } else if (item.state !== 'paused' && item.state !== 'cancelled') {
        item.state = 'failed';
        item.error = (stderrBuf.trim().slice(-200) || `aria2c exit ${code}`);
        this.onUpdate(true);
      }
      this._pumpQueue();
    });
  }

  // ---------- Quick Convert via FFmpeg ----------
  async quickConvert(inputPath, format) {
    this.conversions = (this.conversions || 0)+1;
    try { return await this._convert(inputPath,format); }
    finally { this.conversions--; }
  }

  async _convert(inputPath, format) {
    if (!inputPath || !fs.existsSync(inputPath)) {
      throw new Error('File not found');
    }
    let ffmpeg = this.tools.findBinary('ffmpeg');
    if (!ffmpeg) {
      ffmpeg = await this.tools.installTool('ffmpeg');
    }

    const dir = path.dirname(inputPath);
    const base = path.basename(inputPath, path.extname(inputPath));
    let outExt = format;
    let ffArgs = ['-y', '-i', inputPath];

    if (format === 'mp3') {
      ffArgs.push('-vn', '-c:a', 'libmp3lame', '-b:a', '320k');
    } else if (format === 'wav') {
      ffArgs.push('-vn', '-c:a', 'pcm_s16le', '-ar', '48000');
    } else if (format === 'm4a') {
      ffArgs.push('-vn', '-c:a', 'aac', '-b:a', '256k');
    } else if (format === 'mp4_edit') {
      outExt = 'mp4';
      ffArgs.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart');
    } else {
      throw new Error(`Unsupported format: ${format}`);
    }

    const outPath = uniqueFilePath(dir, `${base}.${outExt}`);
    ffArgs.push(outPath);

    await new Promise((resolve, reject) => {
      const proc = spawn(ffmpeg, ffArgs, { windowsHide: true, env: this.tools.getEnv() });
      let err = '';
      proc.stderr.on('data', (d) => { err += String(d); });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(err.trim().split(/\r?\n/).slice(-2).join(' ') || `ffmpeg exit ${code}`));
      });
    });
    return outPath;
  }
}

module.exports = {
  BROWSER_UA,
  ToolManager,
  DownloadEngine,
  normalizeUrl,
  isValidDownloadUrl,
  isYouTubeUrl,
  isInstagramUrl,
  isSocialUrl,
  isMagnetUrl,
  detectCategory,
  sanitizeFileName,
  fixMojibakeUtf8,
  parseContentDisposition,
  normalizeTimestamp,
  timestampToSeconds,
  httpRequest
};
