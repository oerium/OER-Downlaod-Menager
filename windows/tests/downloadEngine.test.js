'use strict';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  ToolManager,
  DownloadEngine,
  normalizeUrl,
  isValidDownloadUrl,
  detectCategory,
  parseContentDisposition,
  normalizeTimestamp,
  timestampToSeconds
} = require('../engine/downloadEngine');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function waitForComplete(engine, id, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const t = setInterval(() => {
      const item = engine.downloads.find((d) => d.id === id);
      if (!item) { clearInterval(t); return reject(new Error('Item removed')); }
      if (item.state === 'completed') { clearInterval(t); return resolve(item); }
      if (item.state === 'failed') { clearInterval(t); return reject(new Error(`Failed: ${item.error}`)); }
      if (Date.now() - start > timeoutMs) { clearInterval(t); return reject(new Error('Timeout')); }
    }, 50);
  });
}

async function run() {
  // 1. Unit tests
  assert.strictEqual(normalizeUrl('www.example.com/a.zip'), 'https://www.example.com/a.zip');
  assert.strictEqual(normalizeUrl('youtube.com/watch?v=123'), 'https://youtube.com/watch?v=123');
  assert.strictEqual(isValidDownloadUrl('www.example.com/a.zip'), true);
  assert.strictEqual(isValidDownloadUrl('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567'), true);
  assert.strictEqual(isValidDownloadUrl('not a url'), false);
  assert.strictEqual(detectCategory('movie.mp4', 'file'), 'video');
  assert.strictEqual(detectCategory('archive.zip', 'file'), 'compressed');
  assert.strictEqual(detectCategory('setup.exe', 'file'), 'apps');
  assert.strictEqual(detectCategory('song.mp3', 'file'), 'music');
  assert.strictEqual(parseContentDisposition('attachment; filename*=UTF-8\'\'rapor%202026.pdf'), 'rapor 2026.pdf');
  assert.strictEqual(parseContentDisposition('attachment; filename="VÄ°DEOLAR-20261215T091134Z-1-002.zip"'), 'VİDEOLAR-20261215T091134Z-1-002.zip');
  assert.strictEqual(parseContentDisposition('attachment; filename="Ã§Ä±ktÄ±.mp4"'), 'çıktı.mp4');
  assert.strictEqual(parseContentDisposition('attachment; filename="=?UTF-8?B?xZ9pa2F5ZXRfQXLFn2l2LnppcA==?="'), 'şikayet_Arşiv.zip');
  assert.strictEqual(normalizeTimestamp('90'), '00:01:30');
  assert.strictEqual(normalizeTimestamp('1:30'), '00:01:30');
  assert.strictEqual(normalizeTimestamp('1.30'), '00:01:30');
  assert.strictEqual(normalizeTimestamp('01:02:03'), '01:02:03');
  assert.strictEqual(timestampToSeconds('1.30'), 90);
  assert.strictEqual(timestampToSeconds('01:02:03'), 3723);
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/.test(css), 'styles.css must enforce [hidden] { display: none !important; }');
  const engineSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'downloadEngine.js'), 'utf8');
  assert.ok(!engineSrc.includes('[vcodec^=avc1]'), 'Format selector must not filter avc1 ahead of resolution (breaks 4K/2K)');
  assert.ok(engineSrc.includes("'-S', 'res,fps,vcodec:h264,acodec:aac,ext:mp4:m4a'"), 'Sort order must put res,fps before vcodec:h264');
  assert.ok(engineSrc.includes("'--no-simulate'"), 'Video download must pass --no-simulate when using --print');
  assert.ok(engineSrc.includes("PYTHONUTF8: '1'"), 'ToolManager env must set PYTHONUTF8=1 for Windows Turkish filenames');
  const tm = new ToolManager(os.tmpdir());
  assert.strictEqual(tm.getEnv().PYTHONUTF8, '1');
  console.log('✓ Unit assertions passed');

  // 2. Live HTTP server for segmented, 200-fallback, and pause/resume tests
  const payload = crypto.randomBytes(2.2 * 1024 * 1024); // 2.2 MB
  const expectedHash = sha256(payload);
  let lastUA = '';

  const server = http.createServer((req, res) => {
    lastUA = req.headers['user-agent'] || '';
    if (req.url === '/ranged.zip') {
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Disposition', 'attachment; filename="ranged-test.zip"');
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', payload.length);
        res.writeHead(200);
        return res.end();
      }
      const range = req.headers.range;
      if (range) {
        const m = range.match(/bytes=(\d+)-(\d*)/);
        const start = parseInt(m[1], 10);
        const end = m[2] ? parseInt(m[2], 10) : payload.length - 1;
        const slice = payload.subarray(start, end + 1);
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${payload.length}`,
          'Content-Length': slice.length
        });
        return res.end(slice);
      }
      res.writeHead(200, { 'Content-Length': payload.length });
      return res.end(payload);
    }

    if (req.url === '/ignore-range.bin') {
      // Claims Accept-Ranges on HEAD, but returns 200 OK on Range GET!
      res.setHeader('Accept-Ranges', 'bytes');
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', payload.length);
        res.writeHead(200);
        return res.end();
      }
      res.writeHead(200, { 'Content-Length': payload.length });
      return res.end(payload);
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oer-dm-test-'));

  try {
    const tools = new ToolManager(path.join(tmpDir, 'bin'));
    const settings = {
      lang: 'tr',
      downloadDir: path.join(tmpDir, 'downloads'),
      organizeByCategory: true,
      segmentCount: 4,
      speedLimitKBps: 0,
      autoStart: true
    };
    const engine = new DownloadEngine({
      settingsGetter: () => settings,
      toolManager: tools
    });

    // Test A: Multi-segment (4 segments) download + category folder + Content-Disposition + realistic UA
    const r1 = engine.addDownload({ url: `http://127.0.0.1:${port}/ranged.zip` });
    assert.strictEqual(r1.ok, true);
    const done1 = await waitForComplete(engine, r1.id);
    assert.strictEqual(done1.name, 'ranged-test.zip');
    assert.strictEqual(done1.category, 'compressed');
    assert.ok(done1.filePath.includes('Arşivler'), 'Should be saved into Arşivler category folder');
    assert.strictEqual(done1.segments.length, 4);
    assert.strictEqual(sha256(fs.readFileSync(done1.filePath)), expectedHash);
    assert.ok(lastUA.includes('Mozilla/5.0'), 'Should send realistic browser User-Agent');
    console.log('✓ Multi-segment (4x) download + SHA-256 + category folder passed');

    // Test B: Server ignoring Range header (returns 200 OK) -> clean single-stream fallback
    const r2 = engine.addDownload({ url: `http://127.0.0.1:${port}/ignore-range.bin` });
    assert.strictEqual(r2.ok, true);
    const done2 = await waitForComplete(engine, r2.id);
    assert.strictEqual(sha256(fs.readFileSync(done2.filePath)), expectedHash);
    assert.strictEqual(done2.received, payload.length);
    console.log('✓ Range-ignoring server (200 OK) fallback + SHA-256 passed');
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('✗ Test failed:', err);
  process.exit(1);
});
