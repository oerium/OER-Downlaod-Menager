'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const H = require(path.join(ROOT, 'Extension/oer-helpers.js'));

function makeMockElement(map) {
  return {
    querySelector(sel) {
      const list = this.querySelectorAll(sel);
      return list.length ? list[0] : null;
    },
    querySelectorAll(sel) {
      const results = [];
      for (const part of sel.split(',').map((s) => s.trim())) {
        if (map[part]) results.push(...map[part]);
      }
      return results;
    }
  };
}

// =========================================================================
// Madde 3: Başlık Çubuğu Koşullu Güncelle Butonu
// =========================================================================
test('Item 3: Header Update button is conditional on macOS and Windows', () => {
  const swiftUpdate = fs.readFileSync(path.join(ROOT, 'App/Sources/DownloadManager/Services/UpdateChecker.swift'), 'utf8');
  const swiftContent = fs.readFileSync(path.join(ROOT, 'App/Sources/DownloadManager/Views/ContentView.swift'), 'utf8');
  const winHtml = fs.readFileSync(path.join(ROOT, 'windows/index.html'), 'utf8');
  const winRenderer = fs.readFileSync(path.join(ROOT, 'windows/renderer.js'), 'utf8');

  assert.match(swiftUpdate, /var\s+hasUpdate\s*:\s*Bool/, 'UpdateChecker should expose hasUpdate');
  assert.match(swiftContent, /if\s+updater\.hasUpdate\s*\{/, 'ContentView should conditionally render Update button');
  assert.match(winHtml, /id="quickUpdate"\s+hidden/, 'Windows quickUpdate button should start hidden');
  assert.match(winRenderer, /quickUpdate\.hidden\s*=\s*!hasUpdate/, 'Windows renderer should toggle quickUpdate.hidden based on hasUpdate');
});

// =========================================================================
// Madde 5: X/Twitter & Instagram Per-Post URL Extraction & No Corner Button
// =========================================================================
test('Item 5: X/Twitter and Instagram have no fixed-corner float button and extract per-post URLs', () => {
  const contentJs = fs.readFileSync(path.join(ROOT, 'Extension/content.js'), 'utf8');
  assert.doesNotMatch(contentJs, /oer-ig-float-wrap/, 'Instagram must not create fixed-corner float wrapper');
  assert.doesNotMatch(contentJs, /EXTRA_SITES[\s\S]*twitter\.com/, 'X/Twitter must not be in fixed-corner EXTRA_SITES');

  // X/Twitter: prefers <time> parent status link over quoted tweet link
  const mainStatusLink = {
    getAttribute: (k) => (k === 'href' ? '/alice/status/111222333/photo/1' : null)
  };
  const quotedStatusLink = {
    getAttribute: (k) => (k === 'href' ? '/bob/status/999888777' : null)
  };
  const timeEl = {
    closest: (sel) => (sel.includes('/status/') ? mainStatusLink : null)
  };
  const tweetEl = makeMockElement({
    'time': [timeEl],
    'a[href*="/status/"]': [quotedStatusLink, mainStatusLink]
  });
  assert.equal(
    H.extractPostUrl(tweetEl, { site: 'twitter', fallbackUrl: 'https://x.com/home', origin: 'https://x.com' }),
    'https://x.com/alice/status/111222333'
  );

  // Instagram: extracts /p/ or /reel/ link cleanly without query params
  const igEl = makeMockElement({
    'a[href*="/p/"]': [{ getAttribute: (k) => (k === 'href' ? '/p/CxYz12345/?img_index=2' : null) }]
  });
  assert.equal(
    H.extractPostUrl(igEl, { site: 'instagram', fallbackUrl: 'https://www.instagram.com/', origin: 'https://www.instagram.com' }),
    'https://www.instagram.com/p/CxYz12345/'
  );

  // Anchored popup positioning stays inside viewport bounds
  const pos = H.computeAnchoredPosition(
    { left: 1180, right: 1260, top: 760, bottom: 788 },
    { width: 272, height: 210 },
    { width: 1280, height: 800 }
  );
  assert.ok(pos.left >= 8 && pos.left + 272 <= 1280 - 8, `left clamped: ${pos.left}`);
  assert.ok(pos.top >= 8 && pos.top + 210 <= 800 - 8, `top clamped: ${pos.top}`);
});

// =========================================================================
// Madde 17: Audio Volume Auto-Lowering Root Cause Fix
// =========================================================================
test('Item 17: Audio volume and muted are NEVER modified when wheel control is disabled or on playback events', () => {
  const contentJs = fs.readFileSync(path.join(ROOT, 'Extension/content.js'), 'utf8');
  assert.doesNotMatch(contentJs, /wheelLimit/, 'Stale wheelLimit clamp must be removed');
  assert.doesNotMatch(contentJs, /addEventListener\(\s*['"]volumechange['"]/, 'volumechange hijacking listener must be removed');

  const writes = [];
  const rawVideo = { volume: 0.85, muted: false, playbackRate: 1 };
  const video = new Proxy(rawVideo, {
    set(target, prop, val) {
      writes.push({ prop, val });
      target[prop] = val;
      return true;
    }
  });

  // Playback preference update changes rate only, NEVER volume or muted
  const changed = H.applyPlaybackPreferences(video, { hasRate: true, preferredRate: 1.5, inAd: false });
  assert.equal(changed, true);
  assert.equal(rawVideo.playbackRate, 1.5);
  assert.equal(rawVideo.volume, 0.85);
  assert.equal(rawVideo.muted, false);
  assert.deepEqual(writes.filter((w) => w.prop === 'volume' || w.prop === 'muted'), []);

  // When wheelVolumeEnabled is false, wheel events NEVER touch volume or muted
  const resOff = H.handleWheelVolumeEvent(video, {
    wheelVolumeEnabled: false,
    deltaY: 120,
    isOnWatchPage: true,
    insidePlayer: true
  });
  assert.equal(resOff, null);
  assert.equal(rawVideo.volume, 0.85);
  assert.equal(rawVideo.muted, false);
  assert.deepEqual(writes.filter((w) => w.prop === 'volume' || w.prop === 'muted'), []);

  // When wheelVolumeEnabled is true, explicit wheel gesture adjusts volume only (not muted)
  const resUp = H.handleWheelVolumeEvent(video, {
    wheelVolumeEnabled: true,
    deltaY: -100,
    isOnWatchPage: true,
    insidePlayer: true
  });
  assert.equal(resUp, 0.9);
  assert.equal(rawVideo.volume, 0.9);
  assert.equal(rawVideo.muted, false);
  assert.deepEqual(writes.filter((w) => w.prop === 'muted'), []);
});

// =========================================================================
// Madde 18: Smart Media Type Detection (Photo vs Video vs Mixed)
// =========================================================================
test('Item 18: Detects photo vs video vs mixed across X, Instagram, YouTube, and general web', () => {
  // 1) X/Twitter Photo
  const xPhotoEl = makeMockElement({
    '[data-testid="tweetPhoto"] img': [{
      getAttribute: (k) => (k === 'src' ? 'https://pbs.twimg.com/media/AbCdEfG?format=jpg&name=medium' : null),
      closest: () => null
    }]
  });
  const xPhoto = H.detectMediaType({ url: 'https://x.com/user/status/123', element: xPhotoEl, hostname: 'x.com' });
  assert.equal(xPhoto.kind, 'photo');
  assert.equal(xPhoto.directPhotoUrl, 'https://pbs.twimg.com/media/AbCdEfG?format=jpg&name=orig');
  const xPhotoTr = H.getDownloadMenuSpec(xPhoto, { site: 'twitter', siteName: 'X / Twitter', isTurkish: true });
  const xPhotoEn = H.getDownloadMenuSpec(xPhoto, { site: 'twitter', siteName: 'X / Twitter', isTurkish: false });
  assert.equal(xPhotoTr.triggerLabel, 'Fotoğraf İndir');
  assert.equal(xPhotoTr.options[0].label, 'Fotoğraf İndir');
  assert.equal(xPhotoEn.triggerLabel, 'Download Photo');
  assert.equal(xPhotoEn.options[0].label, 'Download Photo');

  // 2) X/Twitter Video
  const xVideoEl = makeMockElement({
    '[data-testid="videoPlayer"]': [{}]
  });
  const xVideo = H.detectMediaType({ url: 'https://x.com/user/status/456', element: xVideoEl, hostname: 'x.com' });
  assert.equal(xVideo.kind, 'video');
  const xVideoTr = H.getDownloadMenuSpec(xVideo, { site: 'twitter', siteName: 'X / Twitter', isTurkish: true });
  const xVideoEn = H.getDownloadMenuSpec(xVideo, { site: 'twitter', siteName: 'X / Twitter', isTurkish: false });
  assert.equal(xVideoTr.triggerLabel, 'Video İndir');
  assert.equal(xVideoTr.options[0].label, 'Video İndir');
  assert.equal(xVideoEn.triggerLabel, 'Download Video');
  assert.equal(xVideoEn.options[0].label, 'Download Video');

  // 3) Instagram Photo (ignores small avatar img)
  const igPhotoEl = makeMockElement({
    'img': [
      { getAttribute: (k) => (k === 'alt' ? "alice's profile picture" : 'https://scontent.cdninstagram.com/avatar.jpg'), naturalWidth: 32, naturalHeight: 32 },
      { getAttribute: (k) => (k === 'src' ? 'https://scontent.cdninstagram.com/v/photo123.jpg' : ''), naturalWidth: 1080, naturalHeight: 1350 }
    ]
  });
  const igPhoto = H.detectMediaType({ url: 'https://www.instagram.com/p/ABC123/', element: igPhotoEl, hostname: 'www.instagram.com' });
  assert.equal(igPhoto.kind, 'photo');
  assert.equal(H.getDownloadMenuSpec(igPhoto, { site: 'instagram', isTurkish: true }).triggerLabel, 'Fotoğraf İndir');

  // 4) Instagram Reel
  const igReel = H.detectMediaType({ url: 'https://www.instagram.com/reel/XYZ789/', hostname: 'www.instagram.com' });
  assert.equal(igReel.kind, 'video');
  assert.equal(H.getDownloadMenuSpec(igReel, { site: 'instagram', isTurkish: true }).triggerLabel, 'Video İndir');

  // 5) Instagram Mixed Carousel (video + photo + Next button)
  const igMixedEl = makeMockElement({
    'video': [{}],
    'button[aria-label*="Next"]': [{}],
    'img': [{ getAttribute: (k) => (k === 'src' ? 'https://scontent.cdninstagram.com/v/slide2.jpg' : ''), naturalWidth: 1080, naturalHeight: 1080 }]
  });
  const igMixed = H.detectMediaType({ url: 'https://www.instagram.com/p/MIXED99/', element: igMixedEl, hostname: 'www.instagram.com' });
  assert.equal(igMixed.kind, 'mixed');
  assert.equal(igMixed.isCarousel, true);
  const igMixedSpec = H.getDownloadMenuSpec(igMixed, { site: 'instagram', isTurkish: true });
  assert.ok(igMixedSpec.options.some((o) => o.label === 'Video İndir'));
  assert.ok(igMixedSpec.options.some((o) => o.label === 'Fotoğraf İndir'));

  // 6) YouTube & General Web
  const yt = H.detectMediaType({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  assert.equal(yt.kind, 'video');
  const webImg = H.detectMediaType({ url: 'https://example.com/gallery/sunset.webp' });
  assert.equal(webImg.kind, 'photo');
  const webVid = H.detectMediaType({ url: 'https://example.com/clips/demo.mp4' });
  assert.equal(webVid.kind, 'video');
});

// =========================================================================
// Madde 19: YouTube A-B Loop Controller
// =========================================================================
test('Item 19: YouTube A-B Loop sets range, loops via timeupdate, resets on navigation, and never touches audio/rate', () => {
  assert.equal(H.parseTimeSec('01:30'), 90);
  assert.equal(H.parseTimeSec('1:02:03'), 3723);
  assert.equal(H.formatTimeSec(90), '01:30');
  assert.equal(H.formatTimeSec(3723), '1:02:03');

  const loop = H.createABLoopController();
  loop.onVideoChange('videoA11111');

  // Cannot enable before range is set
  assert.equal(loop.toggle(true).ok, false);

  // Set A = 12s, B = 25s
  assert.equal(loop.setStart(12).ok, true);
  assert.equal(loop.setEnd(10).ok, false); // B <= A rejected
  assert.equal(loop.setEnd(25).ok, true);
  assert.equal(loop.toggle(true).ok, true);
  assert.equal(loop.getState().enabled, true);

  // Proxy video verifies volume, muted, playbackRate are never touched
  const touched = [];
  const rawVideo = { currentTime: 18, seeking: false, volume: 0.7, muted: false, playbackRate: 1.25 };
  const video = new Proxy(rawVideo, {
    set(target, prop, val) {
      touched.push(prop);
      target[prop] = val;
      return true;
    }
  });

  // Inside [A, B]: does not seek
  assert.equal(loop.handleTimeUpdate(video), false);
  assert.equal(rawVideo.currentTime, 18);

  // Reaches B: jumps back to A
  rawVideo.currentTime = 25.1;
  assert.equal(loop.handleTimeUpdate(video), true);
  assert.equal(rawVideo.currentTime, 12);

  // Below A: jumps to A
  rawVideo.currentTime = 5;
  assert.equal(loop.handleTimeUpdate(video), true);
  assert.equal(rawVideo.currentTime, 12);

  // Seeking: ignored
  rawVideo.seeking = true;
  rawVideo.currentTime = 30;
  assert.equal(loop.handleTimeUpdate(video), false);
  assert.equal(rawVideo.currentTime, 30);
  rawVideo.seeking = false;

  // Audio & playbackRate untouched
  assert.equal(rawVideo.volume, 0.7);
  assert.equal(rawVideo.muted, false);
  assert.equal(rawVideo.playbackRate, 1.25);
  assert.equal(touched.includes('volume'), false);
  assert.equal(touched.includes('muted'), false);
  assert.equal(touched.includes('playbackRate'), false);

  // SPA navigation to new video clears A-B loop state
  loop.onVideoChange('videoB22222');
  assert.deepEqual(loop.getState(), { enabled: false, start: null, end: null, videoId: 'videoB22222' });

  // Reset works cleanly
  loop.setRange('0:10', '0:20');
  loop.toggle(true);
  loop.reset();
  assert.equal(loop.getState().enabled, false);
  assert.equal(loop.getState().start, null);
  assert.equal(loop.getState().end, null);
});
