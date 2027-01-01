// OER Download Manager — content script
// 1) In Safari (no downloads API) intercepts clicks on file links.
// 2) Reports <video>/<audio>/<source> URLs on the page to the background script.
// 3) Minimalist YouTube Player Dock (12 features) & Instagram In-Page Download Popup.
(() => {
  'use strict';
  const api = typeof browser !== 'undefined' ? browser : chrome;
  const H = (typeof globalThis !== 'undefined' && globalThis.OERHelpers) || (typeof window !== 'undefined' && window.OERHelpers);
  const DL_EXT = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|dmg|pkg|iso|exe|msi|apk|deb|rpm|pdf|epub|mobi|doc|docx|xls|xlsx|ppt|pptx|mp4|mkv|avi|mov|webm|mp3|flac|wav|m4a|aac|ogg|jar|bin|img|csv|psd|ai|ttf|otf|woff2?)(\?|#|$)/i;

  let state = { online: false, clickIntercept: false, settings: { intercept: true } };

  // ---------- #19: Tarayıcı dili Türkçe değilse OER çubuğu ve bildirimleri İngilizce gösterilir ----------
  const OER_IS_TR = String((api.i18n && api.i18n.getUILanguage && api.i18n.getUILanguage()) || navigator.language || '').toLowerCase().startsWith('tr');
  const OER_EN = {
    '! Başlangıç bitişten küçük olmalı': '! Start must be before end', '! Başlangıç veya bitiş süresi girin': '! Enter a start or end time',
    '! OER Download Manager açık mı?': '! Is OER Download Manager running?', '✂️ Aralığı İndir': '✂️ Download Range',
    'Başlangıç': 'Start', 'Bitiş': 'End', 'Şu An': 'Now', 'Video Kes — Aralık Seçerek İndir': 'Cut Video — Download a Range',
    'Akıllı Otomatik İndir': 'Smart Auto Download', 'Altyazı bulunamadı': 'No subtitles found', 'Altyazı hazırlanıyor…': 'Preparing subtitles…',
    'Altyazı yok': 'No subtitles', 'Altyazı İndir (.SRT)': 'Download Subtitles (.SRT)', 'A–B Döngü kapalı': 'A–B loop off',
    'A–B Döngü aktif': 'A–B loop on', 'Ekran Görüntüsü Al (.PNG)': 'Take Screenshot (.PNG)', 'Fare Tekerleği ile Ses': 'Mouse Wheel Volume',
    'Fotoğraf / Albüm İndir': 'Download Photo / Album', 'Fotoğraf / Galeri İndir': 'Download Photo / Gallery',
    'Gelişmiş Tekrarlayıcı (Loop / A–B)': 'Advanced Looper (Loop / A–B)', 'Gelişmiş Tekrarlayıcı': 'Advanced Looper', 'Gönderiliyor…': 'Sending…',
    'Görsel': 'Image', 'Hikaye / Öne Çıkanlar': 'Stories / Highlights', 'Kayıpsız (WAV)': 'Lossless (WAV)', 'Kompakt Moda Geç': 'Switch to Compact Mode',
    'Küçük Resim / Kapak (.JPG)': 'Thumbnail / Cover (.JPG)', 'MP3 / WAV Dönüştürücü': 'MP3 / WAV Converter', 'Müzik (MP3)': 'Music (MP3)',
    'OER ile İndir (TR + EN)': 'Download with OER (TR + EN)', 'OER Çubuğunu Göster': 'Show OER Bar', 'Odak Modu (Çevreyi Yumuşat)': 'Focus Mode (Dim Surroundings)',
    'Oynatma Hızı (1x / 1.25x / 1.5x / 2x / 0.75x)': 'Playback Speed (1x / 1.25x / 1.5x / 2x / 0.75x)', 'Reel / Video İndir': 'Download Reel / Video',
    'Resim İçinde Resim (PiP)': 'Picture in Picture (PiP)', 'Sekme dışı duraklatma açık': 'Pause on tab leave: on', 'Sekme dışı duraklatma kapalı': 'Pause on tab leave: off',
    'Sekmeden Çıkınca Duraklat': 'Pause When Leaving Tab', 'Sinema Modu (Işıkları Kapat)': 'Cinema Mode (Lights Off)', 'Tekerlek sesi açık': 'Wheel volume on',
    'Tekerlek sesi kapalı': 'Wheel volume off', 'Tekrar açık': 'Repeat on', 'Tekrar kapalı': 'Repeat off', 'Tüm Profili İndir': 'Download Entire Profile',
    'Tüm Proje / Görselleri İndir': 'Download Whole Project / Images', 'Türkçe Altyazı (Anında)': 'Turkish Subtitles (Instant)', 'VTT boş': 'Empty VTT',
    'Video Kes (Aralık Seçerek İndir)': 'Cut Video (Download a Range)', 'Video İndir (1080p)': 'Download Video (1080p)',
    'Video İndir (4K / 1080p / Kırp)': 'Download Video (4K / 1080p / Trim)', 'Video İndir (En Yüksek)': 'Download Video (Best)',
    'Video İzlerken Hızlı Arama': 'Quick Seek While Watching', 'Yalnızca Ses İndir': 'Download Audio Only', 'Yorumlar Bölümünü Gizle': 'Hide Comments',
    'Yorumlar gösteriliyor': 'Comments shown', 'Yüzen Mini Oynatıcı (Kaydırırken)': 'Floating Mini Player (While Scrolling)',
    'Yüzen oynatıcı açık': 'Floating player on', 'Yüzen oynatıcı kapalı': 'Floating player off', 'Önerilen': 'Recommended',
    'İngilizce Altyazı (Anında)': 'English Subtitles (Instant)', '✓ OER kuyruğuna eklendi': '✓ Added to OER queue', '⬇ OER İndir': '⬇ OER Download',
    'Ses / MP3 Dönüştürücü': 'Audio / MP3 Converter', 'Video İndir (OER)': 'Download Video (OER)', 'Tüm Oynatma Listesi': 'Whole Playlist',
    'Tüm Videoyu Tekrarla': 'Repeat Whole Video',
    'Fotoğraf İndir': 'Download Photo', 'Video İndir': 'Download Video', 'Medya İndir': 'Download Media',
    'Tüm Albümü İndir': 'Download Full Album', 'A–B Döngüyü Başlat': 'Start A–B Loop',
    'Döngüyü Durdur': 'Stop A–B Loop', 'Sıfırla': 'Reset', 'A–B sıfırlandı': 'A–B reset',
    'A noktası ayarlandı': 'Point A set', 'B noktası ayarlandı': 'Point B set',
    'Önce geçerli A ve B noktası seçin': 'Set valid A and B points first',
    'B noktası A’dan büyük olmalı': 'Point B must be after A',
    'Tarayıcı oturumun otomatik kullanılır.': 'Your browser session is used automatically.'
  };
  const OER_EN_KEYS = Object.keys(OER_EN).sort((a, b) => b.length - a.length);
  function oerT(str) {
    if (OER_IS_TR || typeof str !== 'string') return str;
    const t = str.trim();
    if (OER_EN[t]) return str.replace(t, OER_EN[t]);
    let out = str;
    for (const k of OER_EN_KEYS) if (k.length >= 6 && out.includes(k)) out = out.split(k).join(OER_EN[k]);
    return out.replace(/^Hız: /, 'Speed: ');
  }
  function oerTranslateTree(root) {
    if (OER_IS_TR || !root || !root.querySelectorAll) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) { const v = oerT(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
    for (const el of root.querySelectorAll('[placeholder],[title]')) {
      for (const a of ['placeholder', 'title']) { const v = el.getAttribute(a); if (v) { const tv = oerT(v); if (tv !== v) el.setAttribute(a, tv); } }
    }
  }
  if (!OER_IS_TR) {
    new MutationObserver((muts) => {
      for (const m of muts) for (const node of m.addedNodes) {
        if (node.nodeType === 1 && (String(node.className || '').includes('oer') || node.id?.startsWith?.('oer'))) oerTranslateTree(node);
        else if (node.nodeType === 1 && node.closest && node.closest('[class*="oer"]')) oerTranslateTree(node);
        else if (node.nodeType === 3 && node.parentElement && node.parentElement.closest('[class*="oer"]')) {
          const v = oerT(node.nodeValue); if (v !== node.nodeValue) node.nodeValue = v;
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  const IS_FIREFOX = typeof browser !== 'undefined' && String(browser.runtime.getURL('')).startsWith('moz-extension:');

  function refresh() {
    const apply = (r) => { if (r) state = r; };
    try {
      if (IS_FIREFOX) {
        browser.runtime.sendMessage({ type: 'status' }).then(apply, () => {});
      } else {
        api.runtime.sendMessage({ type: 'status' }, (r) => { if (!api.runtime.lastError) apply(r); });
      }
    } catch {}
  }
  refresh();
  setInterval(refresh, 30000);
  window.addEventListener('focus', refresh);

  function send(msg) {
    return new Promise((resolve) => {
      try {
        if (IS_FIREFOX) browser.runtime.sendMessage(msg).then(resolve, () => resolve(null));
        else api.runtime.sendMessage(msg, (r) => resolve(api.runtime.lastError ? null : r));
      } catch { resolve(null); }
    });
  }

  function leftToBrowser(urlOrHost) {
    let h = '';
    try { h = /^https?:/i.test(urlOrHost) ? new URL(urlOrHost).hostname : String(urlOrHost); } catch { return false; }
    h = h.toLowerCase().replace(/^www\./, '');
    const list = [...(state.browserOnlySites || []), ...(state.bypassHosts || [])];
    return !!h && list.some((s) => h === s || h.endsWith('.' + s));
  }

  let passThrough = null;
  document.addEventListener('click', (e) => {
    if (!state.clickIntercept || !state.settings?.intercept) return;
    if (!state.online && !(state.canLaunch && state.settings?.autoLaunch)) return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (a === passThrough) { passThrough = null; return; }
    const href = a.href;
    if (!/^https?:/i.test(href)) return;
    if (leftToBrowser(location.hostname) || leftToBrowser(href)) return;
    const list = state.captureExtensions || [];
    const m = href.split(/[?#]/)[0].match(/\.([a-z0-9]{1,8})$/i);
    const ext = m ? m[1].toLowerCase() : '';
    if (list.length ? !(ext && list.includes(ext)) : !(a.hasAttribute('download') || DL_EXT.test(href))) return;
    e.preventDefault();
    e.stopPropagation();
    send({ type: 'download', url: href, filename: a.getAttribute('download') || '', referer: location.href, kind: 'file' }).then((r) => {
      if (r && r.ok) { if (!state.online) refresh(); return; }
      passThrough = a;
      a.click();
    });
  }, true);

  const reported = new Set();
  function scanMedia() {
    const items = [];
    document.querySelectorAll('video, audio, source').forEach((el) => {
      const src = el.currentSrc || el.src || el.getAttribute('src');
      if (!src || !/^https?:/i.test(src) || reported.has(src)) return;
      reported.add(src);
      items.push({ url: src, type: el.getAttribute('type') || '', name: document.title ? document.title.slice(0, 80) : '' });
    });
    if (items.length) {
      try { api.runtime.sendMessage({ type: 'pageMedia', items }); } catch {}
    }
  }
  scanMedia();
  document.addEventListener('play', scanMedia, true);
  document.addEventListener('loadedmetadata', scanMedia, true);
  let n = 0;
  const iv = setInterval(() => { scanMedia(); if (++n > 20) clearInterval(iv); }, 3000);

  // =========================================================================
  // OER Download Manager — Minimalist Styles (YouTube Dock + Instagram Popup)
  // =========================================================================
  function injectOERStyles() {
    if (document.getElementById('oer-dm-styles')) return;
    const style = document.createElement('style');
    style.id = 'oer-dm-styles';
    style.textContent = `
      /* Minimalist Matte YouTube Player-Connected Dock */
      .oer-yt-dock {
        position: relative; z-index: 2020;
        display: flex; align-items: center; justify-content: space-between;
        height: 40px; padding: 0 12px; margin: 0 0 10px 0;
        background: #121212;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-top: none;
        border-radius: 0 0 12px 12px;
        color: #d4d4d8;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, sans-serif;
        user-select: none;
      }
      html:not([dark]) .oer-yt-dock {
        background: #f4f4f5;
        border-color: rgba(0, 0, 0, 0.08);
        color: #27272a;
      }
      .oer-yt-dock.compact {
        height: 28px; justify-content: flex-end; background: transparent;
        border: none; padding: 0; margin: 4px 0 6px 0;
      }
      .oer-yt-group { display: flex; align-items: center; gap: 4px; position: relative; }
      .oer-yt-sep { width: 1px; height: 16px; background: rgba(255,255,255,0.10); margin: 0 6px; }
      html:not([dark]) .oer-yt-sep { background: rgba(0,0,0,0.10); }
      .oer-yt-icon-btn {
        position: relative; display: inline-flex; align-items: center; justify-content: center;
        width: 32px; height: 30px; border-radius: 7px; border: none; background: transparent;
        color: inherit; cursor: pointer; opacity: 0.82;
        transition: background .14s ease, opacity .14s ease, color .14s ease;
      }
      .oer-yt-icon-btn:hover { background: rgba(255,255,255,0.08); opacity: 1; color: #fff; }
      html:not([dark]) .oer-yt-icon-btn:hover { background: rgba(0,0,0,0.07); color: #09090b; }
      .oer-yt-icon-btn.active { color: #10b981; opacity: 1; background: rgba(16,185,129,0.12); }
      .oer-yt-icon-btn svg { width: 17px; height: 17px; stroke: currentColor; fill: none; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
      .oer-yt-speed-btn {
        position: relative; display: inline-flex; align-items: center; justify-content: center;
        min-width: 38px; height: 26px; padding: 0 7px; border-radius: 6px;
        border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05);
        color: inherit; font-size: 11px; font-weight: 700; cursor: pointer; opacity: 0.88;
        transition: background .14s ease, color .14s ease, border-color .14s ease;
      }
      .oer-yt-speed-btn:hover { background: rgba(255,255,255,0.12); opacity: 1; color: #fff; }
      .oer-yt-speed-btn.active { color: #10b981; border-color: rgba(16,185,129,0.45); background: rgba(16,185,129,0.14); opacity: 1; }
      .oer-yt-speed-btn[data-tip]:hover::after {
        content: attr(data-tip); position: absolute; bottom: calc(100% + 7px); left: 50%; transform: translateX(-50%);
        white-space: nowrap; padding: 4px 8px; border-radius: 6px; background: rgba(24,24,27,0.96); color: #f4f4f5;
        border: 1px solid rgba(255,255,255,0.1); font-size: 11px; font-weight: 500; pointer-events: none; z-index: 9999;
      }
      .oer-yt-icon-btn[data-tip]:hover::after {
        content: attr(data-tip);
        position: absolute; bottom: calc(100% + 7px); left: 50%; transform: translateX(-50%);
        white-space: nowrap; padding: 4px 8px; border-radius: 6px;
        background: rgba(24, 24, 27, 0.96); color: #f4f4f5;
        border: 1px solid rgba(255,255,255,0.1);
        font-size: 11px; font-weight: 500; pointer-events: none; z-index: 9999;
        box-shadow: 0 4px 12px rgba(0,0,0,0.35);
      }
      .oer-yt-toast {
        font-size: 11px; font-weight: 500; color: #10b981; opacity: 0;
        transition: opacity .2s ease; margin-left: 8px; white-space: nowrap;
      }
      .oer-yt-toast.show { opacity: 1; }

      /* Minimalist Popover Menus */
      .oer-yt-pop {
        position: absolute; top: calc(100% + 6px); left: 0; min-width: 225px;
        padding: 8px; border-radius: 10px;
        background: rgba(20, 20, 22, 0.97);
        border: 1px solid rgba(255, 255, 255, 0.10);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(14px);
        color: #e4e4e7; display: none; flex-direction: column; gap: 4px; z-index: 99999;
      }
      .oer-yt-pop.right { left: auto; right: 0; }
      .oer-yt-pop.open { display: flex; }
      .oer-yt-pop-title {
        font-size: 11px; font-weight: 600; color: #a1a1aa; padding: 3px 6px 5px;
        border-bottom: 1px solid rgba(255,255,255,0.07); margin-bottom: 2px;
      }
      .oer-yt-pop-item {
        display: flex; align-items: center; justify-content: space-between;
        padding: 6px 8px; border-radius: 6px; border: none; background: transparent;
        color: #e4e4e7; font-size: 12px; font-weight: 500; cursor: pointer; text-align: left;
      }
      .oer-yt-pop-item:hover { background: rgba(255,255,255,0.08); color: #fff; }
      .oer-yt-pop-item.active { color: #10b981; background: rgba(16,185,129,0.10); }
      .oer-yt-pop-badge { font-size: 10px; color: #a1a1aa; background: rgba(255,255,255,0.06); padding: 1px 6px; border-radius: 4px; }
      .oer-yt-pop-row { display: flex; align-items: center; gap: 5px; padding: 4px 6px; }
      .oer-yt-input {
        width: 72px; padding: 4px 6px; border-radius: 6px; font-size: 11px;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #fff;
      }
      .oer-yt-select {
        width: 100%; padding: 5px 8px; border-radius: 6px; font-size: 11.5px;
        background: #1c1c1f; border: 1px solid rgba(255,255,255,0.12); color: #f4f4f5; outline: none;
      }
      .oer-yt-mini-btn {
        padding: 4px 9px; border-radius: 6px; border: 1px solid rgba(16,185,129,0.4);
        background: rgba(16,185,129,0.14); color: #34d399; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap;
      }
      .oer-yt-mini-btn:hover { background: rgba(16,185,129,0.26); }
      .oer-yt-primary-btn {
        width: 100%; margin-top: 4px; padding: 7px 10px; border-radius: 7px; border: none;
        background: #10b981; color: #052e16; font-size: 12px; font-weight: 700; cursor: pointer;
        transition: background .14s ease;
      }
      .oer-yt-primary-btn:hover { background: #34d399; }
      .oer-yt-trim-label { font-size: 11px; color: #a1a1aa; min-width: 52px; }

      /* Cinema Mode Overlay & Floating Mini Player */
      #oer-cinema-backdrop {
        position: fixed; inset: 0; background: rgba(0, 0, 0, 0.86);
        z-index: 1999; display: none; transition: opacity .25s ease;
      }
      #oer-cinema-backdrop.active { display: block; }
      body.oer-cinema-on #player, body.oer-cinema-on #player-container-outer, body.oer-cinema-on .oer-yt-dock {
        position: relative !important; z-index: 2010 !important;
      }
      body.oer-focus-dim ytd-watch-next-secondary-results-renderer, body.oer-focus-dim #comments { opacity: 0.25; transition: opacity .2s; }
      body.oer-focus-dim ytd-watch-next-secondary-results-renderer:hover, body.oer-focus-dim #comments:hover { opacity: 1; }
      body.oer-hide-comments #comments { display: none !important; }
      .oer-floating-player {
        position: fixed !important; right: 20px !important; bottom: 20px !important;
        width: 380px !important; height: 214px !important; z-index: 99990 !important;
        border-radius: 10px !important; overflow: hidden !important;
        box-shadow: 0 14px 40px rgba(0,0,0,0.65) !important;
      }
      #oer-vol-osd {
        position: fixed; top: 80px; right: 28px; z-index: 99999;
        padding: 6px 12px; border-radius: 8px;
        background: rgba(18,18,20,0.92); border: 1px solid rgba(255,255,255,0.12);
        color: #f4f4f5; font-size: 12px; font-weight: 600;
        opacity: 0; pointer-events: none; transition: opacity .2s;
      }
      #oer-vol-osd.show { opacity: 1; }

      /* Instagram & Shorts Minimalist Emerald Popup */
      .oer-btn {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 6px 12px; border-radius: 999px; cursor: pointer;
        border: 1px solid rgba(52, 211, 153, 0.35);
        background: rgba(18, 22, 21, 0.92);
        color: #e4e4e7; font: 600 12px -apple-system, BlinkMacSystemFont, sans-serif;
        transition: border-color .14s ease, color .14s ease, background .14s ease;
      }
      .oer-btn:hover { border-color: #10b981; color: #fff; background: rgba(6, 46, 35, 0.95); }
      .oer-float-wrap {
        position: fixed; right: 18px; bottom: 18px; z-index: 2147483640;
        display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
      }
      .oer-popup-card {
        width: 268px; border-radius: 14px; padding: 12px;
        background: rgba(18, 20, 20, 0.97);
        border: 1px solid rgba(255, 255, 255, 0.10);
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.58);
        backdrop-filter: blur(16px); color: #e4e4e7;
        display: none; flex-direction: column; gap: 6px;
      }
      .oer-popup-card.open { display: flex; }
      .oer-popup-head {
        display: flex; align-items: center; justify-content: space-between;
        padding-bottom: 7px; border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .oer-popup-title { font-size: 12.5px; font-weight: 700; color: #10b981; }
      .oer-popup-close { background: transparent; border: none; color: #a1a1aa; cursor: pointer; font-size: 14px; padding: 2px 5px; }
      .oer-popup-sub { font-size: 11px; color: #a1a1aa; }
      .oer-opt-btn {
        width: 100%; display: flex; align-items: center; justify-content: space-between;
        padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07);
        color: #f4f4f5; font-size: 12px; font-weight: 500;
      }
      .oer-opt-btn:hover { background: rgba(16,185,129,0.14); border-color: rgba(16,185,129,0.4); }
      .oer-opt-tag { font-size: 10px; color: #34d399; background: rgba(16,185,129,0.12); padding: 2px 6px; border-radius: 999px; }
      .oer-popup-status { font-size: 11px; font-weight: 600; color: #34d399; min-height: 14px; text-align: center; }

      /* Per-Post Inline Download Button (X/Twitter & Instagram) + Anchored Popup */
      .oer-post-btn {
        display: inline-flex; align-items: center; gap: 5px;
        height: 28px; padding: 0 10px; margin-left: 8px;
        border-radius: 999px; cursor: pointer;
        border: 1px solid rgba(16, 185, 129, 0.42);
        background: rgba(16, 185, 129, 0.12);
        color: #10b981;
        font: 600 11.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
        line-height: 1; white-space: nowrap; flex-shrink: 0;
        transition: background .14s ease, border-color .14s ease, color .14s ease;
      }
      .oer-post-btn:hover {
        background: rgba(16, 185, 129, 0.24);
        border-color: #10b981;
        color: #34d399;
      }
      .oer-post-btn svg {
        width: 13px; height: 13px; stroke: currentColor; fill: none;
        stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round;
      }
      .oer-anchored-popup {
        position: fixed; z-index: 2147483645;
        width: 272px; border-radius: 14px; padding: 12px;
        background: rgba(18, 20, 20, 0.98);
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.62);
        backdrop-filter: blur(16px); color: #e4e4e7;
        display: none; flex-direction: column; gap: 6px;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
      }
      .oer-anchored-popup.open { display: flex; }
      .oer-ab-badge {
        font-size: 10.5px; font-weight: 600; color: #34d399;
        padding: 2px 7px; border-radius: 999px;
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(16, 185, 129, 0.35);
        display: none; white-space: nowrap;
      }
      .oer-ab-badge.active { display: inline-flex; align-items: center; }
      .oer-yt-danger-btn {
        padding: 5px 9px; border-radius: 6px;
        border: 1px solid rgba(244, 63, 94, 0.35);
        background: rgba(244, 63, 94, 0.12);
        color: #fda4af; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap;
      }
      .oer-yt-danger-btn:hover { background: rgba(244, 63, 94, 0.24); }
    `;
    document.head.appendChild(style);
  }

  function sendDownload(payload, onToast) {
    if (!api.runtime || !api.runtime.id) {
      if (onToast) onToast('! Uzantı yenilendi — sayfayı yenile (⌘R)');
      return;
    }
    if (onToast) onToast('Gönderiliyor…');
    send(payload).then((r) => {
      if (r && r.ok) {
        if (onToast) onToast('✓ OER kuyruğuna eklendi');
      } else if (!api.runtime || !api.runtime.id) {
        if (onToast) onToast('! Uzantı yenilendi — sayfayı yenile (⌘R)');
      } else {
        if (onToast) onToast((r && r.error) ? `! ${String(r.error).slice(0, 60)}` : '! OER Download Manager açık mı?');
      }
    });
  }

  // =========================================================================
  // Shared Anchored Post Popup (X/Twitter & Instagram — Madde 5 & Madde 18)
  // =========================================================================
  const DL_SVG = '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  let activePostAnchor = null;

  function ensureAnchoredPopup() {
    let card = document.getElementById('oer-anchored-post-popup');
    if (!card) {
      card = document.createElement('div');
      card.id = 'oer-anchored-post-popup';
      card.className = 'oer-anchored-popup';
      document.body.appendChild(card);

      document.addEventListener('click', (e) => {
        if (!card.classList.contains('open')) return;
        if (card.contains(e.target) || (activePostAnchor && activePostAnchor.contains(e.target))) return;
        card.classList.remove('open');
        activePostAnchor = null;
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && card.classList.contains('open')) {
          card.classList.remove('open');
          activePostAnchor = null;
        }
      });
    }
    return card;
  }

  function openAnchoredPostPopup(anchorBtn, { postEl, site, siteName, url }) {
    const card = ensureAnchoredPopup();
    if (card.classList.contains('open') && activePostAnchor === anchorBtn) {
      card.classList.remove('open');
      activePostAnchor = null;
      return;
    }
    activePostAnchor = anchorBtn;

    const targetUrl = url || H.extractPostUrl(postEl, { site, fallbackUrl: location.href, origin: location.origin }) || location.href;
    const mediaInfo = H.detectMediaType({ url: targetUrl, element: postEl, hostname: location.hostname, site });
    const spec = H.getDownloadMenuSpec(mediaInfo, { site, siteName, isTurkish: OER_IS_TR });

    card.replaceChildren();
    const head = document.createElement('div');
    head.className = 'oer-popup-head';
    const titleEl = document.createElement('span');
    titleEl.className = 'oer-popup-title';
    titleEl.textContent = spec.title;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'oer-popup-close';
    closeBtn.title = OER_IS_TR ? 'Kapat' : 'Close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      card.classList.remove('open');
      activePostAnchor = null;
    });
    head.appendChild(titleEl);
    head.appendChild(closeBtn);
    card.appendChild(head);

    const sub = document.createElement('div');
    sub.className = 'oer-popup-sub';
    sub.textContent = OER_IS_TR ? 'Tarayıcı oturumun otomatik kullanılır.' : 'Your browser session is used automatically.';
    card.appendChild(sub);

    const statusEl = document.createElement('div');
    statusEl.className = 'oer-popup-status';

    spec.options.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'oer-opt-btn';
      const lbl = document.createElement('span');
      lbl.textContent = opt.label;
      const tag = document.createElement('span');
      tag.className = 'oer-opt-tag';
      tag.textContent = opt.tag;
      b.appendChild(lbl);
      b.appendChild(tag);
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const dlUrl = (opt.useDirectPhotoUrl && mediaInfo.directPhotoUrl) ? mediaInfo.directPhotoUrl : targetUrl;
        sendDownload({
          type: 'download',
          url: dlUrl,
          referer: targetUrl,
          kind: opt.kind,
          ...(opt.options ? { options: opt.options } : {})
        }, (msg) => {
          statusEl.textContent = oerT(msg);
          setTimeout(() => { statusEl.textContent = ''; }, 2800);
        });
      });
      card.appendChild(b);
    });

    card.appendChild(statusEl);
    card.classList.add('open');

    const rect = anchorBtn.getBoundingClientRect();
    const pos = H.computeAnchoredPosition(
      { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      { width: card.offsetWidth || 272, height: card.offsetHeight || 200 },
      { width: window.innerWidth, height: window.innerHeight }
    );
    card.style.left = `${pos.left}px`;
    card.style.top = `${pos.top}px`;
  }

  // =========================================================================
  // 1) Instagram — Gönderi Altı Yerel İndirme Butonu (Sabit Köşe Butonu Yok)
  // =========================================================================
  if (/(^|\.)instagram\.com$/i.test(location.hostname) && window === window.top) {
    injectOERStyles();

    function mountInstagramPostButton(art) {
      if (!art || art.querySelector('.oer-ig-post-btn')) return;
      const sections = art.querySelectorAll('section');
      const actionBar = sections.length ? sections[0] : (art.querySelector('header') || art);
      if (!actionBar) return;

      const postUrl = H.extractPostUrl(art, { site: 'instagram', fallbackUrl: location.href, origin: location.origin });
      const mediaInfo = H.detectMediaType({ url: postUrl, element: art, hostname: location.hostname, site: 'instagram' });
      const spec = H.getDownloadMenuSpec(mediaInfo, { site: 'instagram', siteName: 'Instagram', isTurkish: OER_IS_TR });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'oer-post-btn oer-ig-post-btn';
      btn.dataset.oerPostBtn = '1';
      btn.innerHTML = `${DL_SVG}<span>${spec.triggerLabel}</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const freshUrl = H.extractPostUrl(art, { site: 'instagram', fallbackUrl: location.href, origin: location.origin });
        openAnchoredPostPopup(btn, { postEl: art, site: 'instagram', siteName: 'Instagram', url: freshUrl });
      });
      actionBar.appendChild(btn);
    }

    function scanIG() {
      const arts = document.querySelectorAll('article, [role="dialog"] article');
      if (arts.length) {
        arts.forEach(mountInstagramPostButton);
      } else if (/^\/(p|reel|reels|tv)\//i.test(location.pathname)) {
        const main = document.querySelector('main');
        if (main && !main.querySelector('.oer-ig-post-btn')) mountInstagramPostButton(main);
      }
    }

    let igTimer = null;
    const scheduleIGScan = () => {
      if (igTimer) return;
      igTimer = setTimeout(() => { igTimer = null; scanIG(); }, 180);
    };
    new MutationObserver(scheduleIGScan).observe(document.documentElement, { childList: true, subtree: true });
    scanIG();
  }

  // =========================================================================
  // 1b) X / Twitter — Gönderi Altı Yerel İndirme Butonu (Sabit Köşe Butonu Yok)
  // =========================================================================
  if (/(^|\.)(twitter\.com|x\.com)$/i.test(location.hostname) && window === window.top) {
    injectOERStyles();

    const postSelector = 'article, [data-testid="tweet"], [role="article"]';
    function postURL(post) {
      const urls = [];
      for (const link of post.querySelectorAll('a[href*="/status/"]')) {
        if (link.closest('[data-testid="quoteTweet"]')) continue;
        if (post.matches('article') && link.closest('article') !== post) continue;
        const match = link.href.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(\w+\/status\/\d+)(?:[/?#]|$)/i);
        if (!match) continue;
        const url = location.origin + '/' + match[1];
        if (link.querySelector('time')) return url;
        urls.push(url);
      }
      return urls.find(url => url === location.origin + location.pathname) || urls[0];
    }

    function mountTweetButton(article) {
      const own = selector => Array.from(article.querySelectorAll(selector)).find(el => !el.closest('[data-testid="quoteTweet"]'));
      const [old, ...duplicates] = Array.from(article.querySelectorAll('.oer-x-post-btn'))
        .filter(el => !el.closest('[data-testid="quoteTweet"]'));
      duplicates.forEach(el => el.remove());
      const tweetUrl = postURL(article);
      const mediaInfo = tweetUrl && H.detectMediaType({ url: tweetUrl, element: article, hostname: location.hostname, site: 'twitter' });
      if (!mediaInfo || (!mediaInfo.hasPhoto && !mediaInfo.hasVideo) ||
          own('[data-testid="promotedIndicator"], [data-testid="placementTracking"]')) {
        old?.remove();
        return;
      }
      const spec = H.getDownloadMenuSpec(mediaInfo, { site: 'twitter', siteName: 'X / Twitter', isTurkish: OER_IS_TR });
      const bar = own('[data-testid="reply"]')?.closest('[role="group"]') ||
        Array.from(article.querySelectorAll('[role="group"]')).reverse().find(el =>
          !el.closest('[data-testid="quoteTweet"]') && !el.closest('[data-testid="videoPlayer"]') &&
          el.querySelector('button, [role="button"]'));
      const beforeBar = bar && bar !== article && article.contains(bar);
      if (old && old.dataset.url === tweetUrl && old.textContent === spec.triggerLabel) {
        if (beforeBar && old.nextElementSibling !== bar) bar.before(old);
        return;
      }
      old?.remove();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'oer-post-btn oer-x-post-btn';
      btn.dataset.oerPostBtn = '1';
      btn.dataset.url = tweetUrl;
      btn.style.cssText = 'display:flex;width:max-content;margin:8px 0;position:relative;z-index:2';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox','0 0 24 24');
      const path = document.createElementNS(icon.namespaceURI, 'path');
      path.setAttribute('d','M12 3v12m-5-5 5 5 5-5M5 20h14');
      icon.appendChild(path);
      btn.append(icon, spec.triggerLabel);
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const url = postURL(article);
        if (url) openAnchoredPostPopup(btn, { postEl: article, site: 'twitter', siteName: 'X / Twitter', url });
      });
      // Keep the button outside the fixed-width engagement row.
      if (beforeBar) bar.before(btn);
      else article.appendChild(btn);
    }

    function scanTweets() {
      document.querySelectorAll(postSelector).forEach(post => {
        if (!post.parentElement?.closest(postSelector)) mountTweetButton(post);
      });
    }

    let xTimer = null;
    const scheduleXScan = () => {
      if (xTimer) return;
      xTimer = setTimeout(() => { xTimer = null; scanTweets(); }, 180);
    };
    new MutationObserver(scheduleXScan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "data-testid", "src"] });
    scanTweets();
  }

  // =========================================================================
  // 2) YouTube — Minimalist Player-Connected Dock (12 Özellik)
  // =========================================================================
  if (/(^|\.)youtube\.com$/i.test(location.hostname) && window === window.top) {
    injectOERStyles();

    const ICONS = {
      video:   '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3z"/></svg>',
      music:   '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
      thumb:   '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>',
      cc:      '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 10a2 2 0 1 0 0 4M16 10a2 2 0 1 0 0 4"/></svg>',
      shot:    '<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
      trim:    '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
      moon:    '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>',
      bulb:    '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
      pip:     '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/></svg>',
      float:   '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="13" height="13" rx="2"/><rect x="8" y="8" width="13" height="13" rx="2"/></svg>',
      loop:    '<svg viewBox="0 0 24 24"><path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
      wheel:   '<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
      noComm:  '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="3" y1="3" x2="21" y2="21"/></svg>',
      tabPaus: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="10" y1="9" x2="10" y2="15"/><line x1="14" y1="9" x2="14" y2="15"/></svg>',
      search:  '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
      close:   '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
      expand:  '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
    };

    const ytPrefs = {
      cinema: false, focusDim: false, floating: false,
      wheelVolume: false, pauseOnBlur: false, hideComments: false, compact: false
    };

    const abLoop = H.createABLoopController();
    let syncABLoopUI = () => {};
    let notifyToast = () => {};

    function getYouTubeVideoId() {
      try {
        const u = new URL(location.href);
        const v = u.searchParams.get('v');
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
        const m = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
        if (m) return m[1];
      } catch {}
      return '';
    }

    function getVideo() {
      const activeShortVid = document.querySelector('ytd-reel-video-renderer[is-active] video.html5-main-video');
      return activeShortVid || document.querySelector('video.html5-main-video');
    }

    let preferredRate = 1, hasRate = false;
    let sponsorEnabled = true;
    let currentVideo = '';
    let ranges = [];
    const skipped = new Set();
    let sponsorRetryTimer = null;
    const inAd = () => Boolean(document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting'));
    function syncControls() {
      document.getElementById('oer-btn-wheel')?.classList.toggle('active', ytPrefs.wheelVolume);
      const spBtn = document.getElementById('oer-btn-sponsor');
      if (spBtn) {
        spBtn.classList.toggle('active', sponsorEnabled);
        spBtn.textContent = sponsorEnabled ? (ranges.length ? `Sponsor (${ranges.length})` : 'Sponsor') : 'Sponsor';
      }
      const btn = document.getElementById('oer-btn-speed');
      if (btn) {
        btn.textContent = preferredRate + 'x';
        btn.classList.toggle('active', preferredRate !== 1);
      }
      syncABLoopUI();
    }
    function applyPlayback() {
      const video = getVideo();
      H.applyPlaybackPreferences(video, { hasRate, preferredRate, inAd: inAd() });
    }
    const SPONSOR_CHAPTER_RE = /(?:^|[\s\-–—:|(\[])(sponsor(?:luk|lu|ed)?|reklam(?:lar)?|iş\s*birliği|is\s*birligi|işbirliği|tanıtım|ürün\s*yerleştirme|paid\s*promotion|ad\s*read|promo)(?:$|[\s\-–—:.)\]])/i;
    function extractChapterSponsorRanges(v) {
      const found = [];
      try {
        const items = Array.from(document.querySelectorAll('ytd-macro-markers-list-item-renderer'));
        if (items.length) {
          const parsed = items.map(el => {
            const title = (el.querySelector('h4, #details h4, .macro-markers')?.textContent || '').trim();
            const tTxt = (el.querySelector('#time, .time')?.textContent || '').trim();
            const sec = parseSec(tTxt);
            return { title, sec };
          }).filter(x => x.sec !== null).sort((a, b) => a.sec - b.sec);
          const dur = (v && Number.isFinite(v.duration) && v.duration > 0) ? v.duration : 0;
          for (let i = 0; i < parsed.length; i++) {
            if (SPONSOR_CHAPTER_RE.test(parsed[i].title)) {
              const start = parsed[i].sec;
              const end = (i + 1 < parsed.length) ? parsed[i + 1].sec : (dur > start ? dur : start + 45);
              if (end > start + 2) found.push([start, end, 'sponsor']);
            }
          }
        }
      } catch {}
      return found;
    }
    async function refreshSponsors(force = false) {
      const id = getYouTubeVideoId();
      abLoop.onVideoChange(id);
      syncABLoopUI();
      if (!force && id === currentVideo && ranges.length > 0) return;
      if (id !== currentVideo) {
        currentVideo = id;
        ranges = [];
        skipped.clear();
      }
      if (sponsorRetryTimer) { clearTimeout(sponsorRetryTimer); sponsorRetryTimer = null; }
      if (!sponsorEnabled || !id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) { syncControls(); return; }
      const result = await send({type:'sponsorSegments', id});
      if (sponsorEnabled && currentVideo === id) {
        const apiSegs = Array.isArray(result) ? result : [];
        const chapSegs = extractChapterSponsorRanges(getVideo());
        ranges = apiSegs.concat(chapSegs).sort((a, b) => a[0] - b[0]);
        syncControls();
        checkAndSkipSponsor(getVideo());
        if (!ranges.length && !force) {
          sponsorRetryTimer = setTimeout(() => {
            if (sponsorEnabled && currentVideo === id && !ranges.length) refreshSponsors(true);
          }, 2500);
        }
      }
    }
    function checkAndSkipSponsor(v) {
      if (!v || !sponsorEnabled || v.seeking || inAd()) return;
      if (getYouTubeVideoId() !== currentVideo) return;
      if (!ranges.length) {
        const chTitle = (document.querySelector('.ytp-chapter-title-content')?.textContent || '').trim();
        if (chTitle && SPONSOR_CHAPTER_RE.test(chTitle)) {
          const chapSegs = extractChapterSponsorRanges(v);
          if (chapSegs.length) { ranges = chapSegs; syncControls(); }
        }
      }
      if (!ranges.length) return;
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
      const now = v.currentTime;
      for (const seg of ranges) {
        const start = seg[0], end = seg[1], cat = seg[2] || 'sponsor';
        const key = `${Math.round(start * 10)}-${Math.round(end * 10)}`;
        const lookaheadStart = Math.max(0, start - 0.18);
        const safeEnd = Math.min(end, Number.isFinite(dur) ? Math.max(0, dur - 0.05) : end);
        if (now >= lookaheadStart && now < safeEnd - 0.05 && !skipped.has(key)) {
          skipped.add(key);
          v.currentTime = safeEnd;
          const lbl = cat === 'selfpromo' ? 'Tanıtım bölümü atlandı'
            : cat === 'interaction' ? 'Hatırlatma bölümü atlandı'
            : 'Sponsor bölümü atlandı';
          notifyToast(lbl);
          break;
        }
      }
    }
    setInterval(() => {
      if (sponsorEnabled && !document.hidden) checkAndSkipSponsor(getVideo());
    }, 250);
    api.storage.local.get(['oerRate','oerWheel','oerSponsor']).then(p => {
      ytPrefs.wheelVolume = p.oerWheel === true;
      sponsorEnabled = p.oerSponsor !== false;
      if (Number.isFinite(p.oerRate) && p.oerRate >= 0.25 && p.oerRate <= 4) { preferredRate = p.oerRate; hasRate = true; }
      syncControls();
      applyPlayback();
      refreshSponsors(true);
    }).catch(()=>{});
    document.addEventListener('yt-navigate-finish', () => {
      const nextId = getYouTubeVideoId();
      abLoop.onVideoChange(nextId);
      syncABLoopUI();
      refreshSponsors(true);
      mountShortsDownloadButtons();
    });
    for (const event of ['loadedmetadata','loadeddata','playing']) document.addEventListener(event, e=>{
      if (e.target === getVideo()) { applyPlayback(); refreshSponsors(false); checkAndSkipSponsor(e.target); }
    },true);
    document.addEventListener('timeupdate', e=>{
      const v = e.target;
      if (v !== getVideo() || inAd()) return;
      // Madde 19: Pürüzsüz A–B Döngü (timeupdate tabanlı, ses/hıza dokunmaz)
      if (abLoop.handleTimeUpdate(v)) return;
      checkAndSkipSponsor(v);
    },true);

    // Madde 25: YouTube Shorts Doğrudan İndirme Butonu
    function mountShortsDownloadButtons() {
      if (!/^\/shorts\//i.test(location.pathname)) return;
      const renderers = document.querySelectorAll('ytd-reel-video-renderer');
      renderers.forEach((renderer) => {
        const actions = renderer.querySelector('#actions, reel-action-bar-view-model');
        if (!actions || actions.querySelector('.oer-shorts-dl-btn')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'oer-post-btn oer-shorts-dl-btn';
        btn.title = OER_IS_TR ? 'Bu YouTube Shorts videosunu indir' : 'Download this YouTube Short';
        btn.style.cssText = 'margin:8px auto 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:48px;height:48px;border-radius:50%;background:rgba(16,185,129,0.92);color:#fff;border:none;cursor:pointer;font-size:10px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.35);';
        btn.innerHTML = `${DL_SVG}<span style="font-size:9px;line-height:1;">${OER_IS_TR ? 'İndir' : 'DL'}</span>`;
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const shortId = getYouTubeVideoId();
          const shortUrl = shortId ? `https://www.youtube.com/shorts/${shortId}` : location.href;
          openAnchoredPostPopup(btn, { postEl: renderer, site: 'youtube', siteName: 'YouTube Shorts', url: shortUrl });
        });
        actions.prepend(btn);
      });
    }
    let shortsObsTimer = null;
    new MutationObserver(() => {
      if (!/^\/shorts\//i.test(location.pathname)) return;
      if (shortsObsTimer) return;
      shortsObsTimer = setTimeout(() => { shortsObsTimer = null; mountShortsDownloadButtons(); }, 220);
    }).observe(document.documentElement, { childList: true, subtree: true });
    mountShortsDownloadButtons();

    function parseSec(s) {
      if (!s) return null;
      const parts = String(s).trim().split(':').map(Number);
      if (parts.some(isNaN)) return null;
      if (parts.length === 1) return parts[0];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    function fmtTime(sec) {
      const total = Math.max(0, Math.floor(Number(sec) || 0));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      const pad = (x) => String(x).padStart(2, '0');
      return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }

    // Cinema backdrop & Volume OSD
    function ensureOverlays() {
      if (!document.getElementById('oer-cinema-backdrop')) {
        const bd = document.createElement('div');
        bd.id = 'oer-cinema-backdrop';
        bd.addEventListener('click', () => {
          ytPrefs.cinema = false;
          bd.classList.remove('active');
          document.body.classList.remove('oer-cinema-on');
          const b = document.getElementById('oer-btn-cinema');
          if (b) b.classList.remove('active');
        });
        document.body.appendChild(bd);
      }
      if (!document.getElementById('oer-vol-osd')) {
        const osd = document.createElement('div');
        osd.id = 'oer-vol-osd';
        document.body.appendChild(osd);
      }
    }

    let osdTimer = null;
    function showOSD(text) {
      const osd = document.getElementById('oer-vol-osd');
      if (!osd) return;
      osd.textContent = text;
      osd.classList.add('show');
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => osd.classList.remove('show'), 1100);
    }

    // Mouse wheel volume over video player (Madde 17: Yalnızca açıkken ve tekerlek hareketinde çalışır; sesi asla otomatik kısmaz)
    document.addEventListener('wheel', (e) => {
      if (!ytPrefs.wheelVolume || !location.pathname.startsWith('/watch')) return;
      const player = e.target && e.target.closest ? e.target.closest('#movie_player') : null;
      if (!player) return;
      const v = getVideo();
      if (!v) return;
      e.preventDefault();
      const nextVol = H.handleWheelVolumeEvent(v, {
        wheelVolumeEnabled: ytPrefs.wheelVolume,
        deltaY: e.deltaY,
        isOnWatchPage: true,
        insidePlayer: true
      });
      if (nextVol !== null) {
        showOSD(`Ses: %${Math.round(nextVol * 100)}`);
      }
    }, { passive: false });

    // Auto-pause on tab blur
    document.addEventListener('visibilitychange', () => {
      if (!ytPrefs.pauseOnBlur || !document.hidden) return;
      const v = getVideo();
      if (v && !v.paused) v.pause();
    });

    // Floating mini-player on scroll
    window.addEventListener('scroll', () => {
      if (!ytPrefs.floating || !location.pathname.startsWith('/watch')) return;
      const mp = document.getElementById('movie_player');
      if (!mp) return;
      if (window.scrollY > 520) mp.classList.add('oer-floating-player');
      else mp.classList.remove('oer-floating-player');
    }, { passive: true });

    function closeAllPops(except) {
      document.querySelectorAll('.oer-yt-pop.open').forEach((p) => { if (p !== except) p.classList.remove('open'); });
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.oer-yt-dock')) closeAllPops(null);
    });

    function mountYTDock() {
      ensureOverlays();
      const oldDock = document.getElementById('oer-yt-minimal-dock');
      if (!location.pathname.startsWith('/watch')) {
        if (oldDock) oldDock.remove();
        return;
      }
      if (oldDock) return;

      // Attach flush to the bottom of the YouTube player container
      const playerAnchor =
        document.querySelector('#primary-inner #player') ||
        document.querySelector('ytd-watch-flexy #player');
      if (!playerAnchor || !playerAnchor.parentNode) return;

      const dock = document.createElement('div');
      dock.id = 'oer-yt-minimal-dock';
      dock.className = 'oer-yt-dock';

      const leftGroup = document.createElement('div');
      leftGroup.className = 'oer-yt-group';
      const rightGroup = document.createElement('div');
      rightGroup.className = 'oer-yt-group';

      const toast = document.createElement('span');
      toast.className = 'oer-yt-toast';
      let toastTimer = null;
      const showToast = (msg) => {
        notifyToast = showToast;
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
      };

      function makeBtn(id, iconKey, tip, onClick) {
        const b = document.createElement('button');
        b.type = 'button';
        if (id) b.id = id;
        b.className = 'oer-yt-icon-btn';
        b.setAttribute('data-tip', tip);
        b.innerHTML = ICONS[iconKey];
        b.addEventListener('click', (e) => { e.stopPropagation(); onClick(b); });
        return b;
      }

      // 1) Video Download Popover (Standart İndirmeler + Trim + Playlist)
      const vidPop = document.createElement('div');
      vidPop.className = 'oer-yt-pop';
      vidPop.innerHTML = `<div class="oer-yt-pop-title">Video İndir (OER)</div>`;
      const trimRow = document.createElement('div');
      trimRow.className = 'oer-yt-pop-row';
      trimRow.innerHTML = `<input class="oer-yt-input" id="oer-trim-s" placeholder="0:00"><input class="oer-yt-input" id="oer-trim-e" placeholder="Bitiş">`;
      [
        { h: 2160, label: '4K Ultra HD', badge: 'MP4' },
        { h: 1440, label: '2K QHD',      badge: 'MP4' },
        { h: 1080, label: '1080p Full HD', badge: 'MP4' },
        { h: 720,  label: '720p HD',     badge: 'MP4' }
      ].forEach((q) => {
        const it = document.createElement('button');
        it.type = 'button'; it.className = 'oer-yt-pop-item';
        it.innerHTML = `<span>${q.label}</span><span class="oer-yt-pop-badge">${q.badge}</span>`;
        it.addEventListener('click', () => {
          const ts = document.getElementById('oer-trim-s')?.value.trim() || undefined;
          const te = document.getElementById('oer-trim-e')?.value.trim() || undefined;
          vidPop.classList.remove('open');
          sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { maxHeight: q.h, trimStart: ts, trimEnd: te } }, showToast);
        });
        vidPop.appendChild(it);
      });
      vidPop.appendChild(trimRow);
      if (location.search.includes('list=')) {
        const pl = document.createElement('button');
        pl.type = 'button'; pl.className = 'oer-yt-pop-item';
        pl.innerHTML = `<span>Tüm Oynatma Listesi</span><span class="oer-yt-pop-badge">LIST</span>`;
        pl.addEventListener('click', () => {
          vidPop.classList.remove('open');
          sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { downloadPlaylist: true } }, showToast);
        });
        vidPop.appendChild(pl);
      }

      // 2) Audio Popover (MP3 / WAV / M4A)
      const audPop = document.createElement('div');
      audPop.className = 'oer-yt-pop';
      audPop.innerHTML = `<div class="oer-yt-pop-title">Ses / MP3 Dönüştürücü</div>`;
      [
        { fmt: 'mp3', label: 'Müzik (MP3)',     badge: '320k' },
        { fmt: 'wav', label: 'Kayıpsız (WAV)',  badge: 'PCM' },
        { fmt: 'm4a', label: 'Apple Ses (M4A)', badge: 'AAC' }
      ].forEach((a) => {
        const it = document.createElement('button');
        it.type = 'button'; it.className = 'oer-yt-pop-item';
        it.innerHTML = `<span>${a.label}</span><span class="oer-yt-pop-badge">${a.badge}</span>`;
        it.addEventListener('click', () => {
          audPop.classList.remove('open');
          sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { audioFormat: a.fmt } }, showToast);
        });
        audPop.appendChild(it);
      });

      // 3) Subtitle Popover (Anında Tarayıcıdan .SRT — 429 Yok! + OER Uygulaması)
      const ccPop = document.createElement('div');
      ccPop.className = 'oer-yt-pop';
      ccPop.innerHTML = `<div class="oer-yt-pop-title">Altyazı İndir (.SRT)</div>`;

      function extractCaptionTracks(html) {
        const key = '"captionTracks":';
        const at = html.indexOf(key);
        if (at < 0) return null;
        let i = at + key.length;
        while (html[i] === ' ') i++;
        if (html[i] !== '[') return null;
        let depth = 0, inStr = false, esc = false;
        for (let j = i; j < html.length; j++) {
          const c = html[j];
          if (inStr) {
            if (esc) esc = false;
            else if (c === '\\') esc = true;
            else if (c === '"') inStr = false;
            continue;
          }
          if (c === '"') inStr = true;
          else if (c === '[' || c === '{') depth++;
          else if (c === ']' || c === '}') {
            depth--;
            if (depth === 0) {
              try { return JSON.parse(html.slice(i, j + 1)); } catch { return null; }
            }
          }
        }
        return null;
      }

      async function downloadInstantSRT(targetLang) {
        ccPop.classList.remove('open');
        showToast('Altyazı hazırlanıyor…');
        try {
          const html = await fetch(location.href, { credentials: 'include' }).then((r) => r.text());
          // #8: İç içe dizilerde bozulan tembel regex yerine dengeli köşeli parantez ayrıştırıcısı
          const tracks = extractCaptionTracks(html);
          if (!tracks) throw new Error('Altyazı bulunamadı');
          if (!tracks.length) throw new Error('Altyazı yok');
          let track = tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith(targetLang));
          let url = track ? track.baseUrl : (tracks[0].baseUrl + `&tlang=${encodeURIComponent(targetLang)}`);
          url = url.replace(/\\u0026/g, '&');
          const vtt = await fetch(url + '&fmt=vtt', { credentials: 'include' }).then((r) => r.text());
          if (!vtt || !vtt.includes('-->')) throw new Error('VTT boş');
          const lines = vtt.replace(/\r/g, '').split('\n');
          const out = [];
          let idx = 1;
          for (let i = 0; i < lines.length; i++) {
            const l = lines[i].trim();
            if (l.includes('-->')) {
              const times = l.replace(/\./g, ',').replace(/ align:.*$/, '');
              const textLines = [];
              while (i + 1 < lines.length && lines[i + 1].trim() !== '') {
                i++;
                const cleaned = lines[i].replace(/<[^>]+>/g, '').trim();
                if (cleaned) textLines.push(cleaned);
              }
              if (textLines.length) {
                out.push(`${idx++}\n${times}\n${textLines.join('\n')}\n`);
              }
            }
          }
          const srt = out.join('\n');
          const title = (document.title || 'youtube').replace(/ - YouTube$/i, '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 90);
          const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${title}.${targetLang}.srt`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          showToast(`✓ ${targetLang.toUpperCase()} .SRT indirildi`);
        } catch (err) {
          sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { subtitlesOnly: true, subtitleLangs: targetLang } }, showToast);
        }
      }

      [
        { label: 'Türkçe Altyazı (Anında)',     badge: 'TR .SRT', fn: () => downloadInstantSRT('tr') },
        { label: 'İngilizce Altyazı (Anında)',  badge: 'EN .SRT', fn: () => downloadInstantSRT('en') },
        { label: 'OER ile İndir (TR + EN)',     badge: 'yt-dlp',  fn: () => {
            ccPop.classList.remove('open');
            sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { subtitlesOnly: true, subtitleLangs: 'en,tr' } }, showToast);
          }
        }
      ].forEach((s) => {
        const it = document.createElement('button');
        it.type = 'button'; it.className = 'oer-yt-pop-item';
        it.innerHTML = `<span>${s.label}</span><span class="oer-yt-pop-badge">${s.badge}</span>`;
        it.addEventListener('click', s.fn);
        ccPop.appendChild(it);
      });

      leftGroup.appendChild(makeBtn('oer-btn-vid', 'video', 'Video İndir (4K / 1080p / Kırp)', () => { closeAllPops(vidPop); vidPop.classList.toggle('open'); }));
      leftGroup.appendChild(makeBtn('oer-btn-aud', 'music', 'MP3 / WAV Dönüştürücü', () => { closeAllPops(audPop); audPop.classList.toggle('open'); }));
      leftGroup.appendChild(makeBtn('oer-btn-thumb', 'thumb', 'Küçük Resim / Kapak (.JPG)', () => {
        sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options: { thumbnailOnly: true } }, showToast);
      }));
      leftGroup.appendChild(makeBtn('oer-btn-cc', 'cc', 'Altyazı İndir (.SRT)', () => { closeAllPops(ccPop); ccPop.classList.toggle('open'); }));
      leftGroup.appendChild(makeBtn('oer-btn-shot', 'shot', 'Ekran Görüntüsü Al (.PNG)', () => {
        const v = getVideo();
        if (!v || !v.videoWidth) return;
        const c = document.createElement('canvas');
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const a = document.createElement('a');
        a.download = `youtube-kare-${Math.floor(v.currentTime)}s.png`;
        a.href = c.toDataURL('image/png');
        a.click();
        showToast('✓ Kare kaydedildi (.PNG)');
      }));

      // 4) Video Kes / Aralık Seçerek İndir Popover (Makas)
      const trimPop = document.createElement('div');
      trimPop.className = 'oer-yt-pop';
      trimPop.style.minWidth = '260px';
      trimPop.innerHTML = '<div class="oer-yt-pop-title">Video Kes — Aralık Seçerek İndir</div>'
        + '<div class="oer-yt-pop-row"><span class="oer-yt-trim-label">Başlangıç</span><input class="oer-yt-input" id="oer-cut-s" placeholder="00:00" style="flex:1"><button type="button" class="oer-yt-mini-btn" id="oer-cut-s-now">Şu An</button></div>'
        + '<div class="oer-yt-pop-row"><span class="oer-yt-trim-label">Bitiş</span><input class="oer-yt-input" id="oer-cut-e" placeholder="01:30" style="flex:1"><button type="button" class="oer-yt-mini-btn" id="oer-cut-e-now">Şu An</button></div>'
        + '<div class="oer-yt-pop-row"><select class="oer-yt-select" id="oer-cut-fmt">'
        + '<option value="v:1080">Video — MP4 (1080p Full HD)</option>'
        + '<option value="v:2160">Video — MP4 (4K Ultra HD)</option>'
        + '<option value="v:720">Video — MP4 (720p HD)</option>'
        + '<option value="a:mp3">Ses — MP3 (320k)</option>'
        + '<option value="a:wav">Ses — WAV (48kHz Kurgu)</option>'
        + '<option value="a:m4a">Ses — M4A (Apple AAC)</option>'
        + '</select></div>'
        + '<div class="oer-yt-pop-row"><button type="button" class="oer-yt-primary-btn" id="oer-cut-go">✂️ Aralığı İndir</button></div>';
      trimPop.querySelector('#oer-cut-s-now').addEventListener('click', () => {
        const v = getVideo();
        if (v) trimPop.querySelector('#oer-cut-s').value = fmtTime(v.currentTime);
      });
      trimPop.querySelector('#oer-cut-e-now').addEventListener('click', () => {
        const v = getVideo();
        if (v) trimPop.querySelector('#oer-cut-e').value = fmtTime(v.currentTime);
      });
      trimPop.querySelector('#oer-cut-go').addEventListener('click', () => {
        const ts = trimPop.querySelector('#oer-cut-s').value.trim();
        const te = trimPop.querySelector('#oer-cut-e').value.trim();
        if (!ts && !te) {
          showToast('! Başlangıç veya bitiş süresi girin');
          return;
        }
        if (ts && te) {
          const sSec = parseSec(ts.replace(/\./g, ':'));
          const eSec = parseSec(te.replace(/\./g, ':'));
          if (sSec == null || eSec == null || sSec >= eSec) {
            showToast('! Başlangıç bitişten küçük olmalı');
            return;
          }
        }
        const sel = trimPop.querySelector('#oer-cut-fmt').value;
        const options = { trimStart: ts || undefined, trimEnd: te || undefined };
        if (sel.startsWith('a:')) {
          options.audioFormat = sel.slice(2);
          options.mode = sel.slice(2);
        } else {
          options.maxHeight = parseInt(sel.slice(2), 10) || 1080;
          options.quality = String(options.maxHeight);
        }
        trimPop.classList.remove('open');
        sendDownload({ type: 'download', url: location.href, referer: location.href, kind: 'video', options }, showToast);
      });

      leftGroup.appendChild(makeBtn('oer-btn-trim', 'trim', 'Video Kes (Aralık Seçerek İndir)', () => {
        closeAllPops(trimPop);
        trimPop.classList.toggle('open');
      }));
      leftGroup.appendChild(toast);
      leftGroup.appendChild(vidPop);
      leftGroup.appendChild(audPop);
      leftGroup.appendChild(ccPop);
      leftGroup.appendChild(trimPop);

      // Right Group: Loop Popover (Madde 19: A–B Döngü — Tek Tık A/B, Toggle, Reset)
      const loopPop = document.createElement('div');
      loopPop.className = 'oer-yt-pop right';
      loopPop.style.minWidth = '265px';
      loopPop.innerHTML = `<div class="oer-yt-pop-title">Gelişmiş Tekrarlayıcı (Loop / A–B)</div>`;
      const fullLoopBtn = document.createElement('button');
      fullLoopBtn.type = 'button'; fullLoopBtn.className = 'oer-yt-pop-item';
      fullLoopBtn.innerHTML = `<span>Tüm Videoyu Tekrarla</span><span class="oer-yt-pop-badge">LOOP</span>`;
      fullLoopBtn.addEventListener('click', () => {
        const v = getVideo();
        if (!v) return;
        v.loop = !v.loop;
        fullLoopBtn.classList.toggle('active', v.loop);
        syncABLoopUI();
        showToast(v.loop ? 'Tekrar açık' : 'Tekrar kapalı');
      });
      loopPop.appendChild(fullLoopBtn);

      const abWrap = document.createElement('div');
      abWrap.innerHTML = ''
        + '<div class="oer-yt-pop-row"><span class="oer-yt-trim-label">Başlangıç (A)</span><input class="oer-yt-input" id="oer-ab-a" placeholder="00:00" style="flex:1"><button type="button" class="oer-yt-mini-btn" id="oer-ab-a-now">Şu An</button></div>'
        + '<div class="oer-yt-pop-row"><span class="oer-yt-trim-label">Bitiş (B)</span><input class="oer-yt-input" id="oer-ab-b" placeholder="00:30" style="flex:1"><button type="button" class="oer-yt-mini-btn" id="oer-ab-b-now">Şu An</button></div>'
        + '<div class="oer-yt-pop-row"><button type="button" class="oer-yt-primary-btn" id="oer-ab-toggle" style="margin-top:0;flex:1">A–B Döngüyü Başlat</button><button type="button" class="oer-yt-danger-btn" id="oer-ab-reset">Sıfırla</button></div>';
      loopPop.appendChild(abWrap);

      const abBadge = document.createElement('span');
      abBadge.id = 'oer-ab-badge';
      abBadge.className = 'oer-ab-badge';

      const abInputA = abWrap.querySelector('#oer-ab-a');
      const abInputB = abWrap.querySelector('#oer-ab-b');
      const abToggleBtn = abWrap.querySelector('#oer-ab-toggle');
      const abResetBtn = abWrap.querySelector('#oer-ab-reset');

      syncABLoopUI = () => {
        const st = abLoop.getState();
        const v = getVideo();
        if (abInputA && document.activeElement !== abInputA) {
          abInputA.value = st.start !== null ? H.formatTimeSec(st.start) : '';
        }
        if (abInputB && document.activeElement !== abInputB) {
          abInputB.value = st.end !== null ? H.formatTimeSec(st.end) : '';
        }
        if (abToggleBtn) {
          abToggleBtn.textContent = oerT(st.enabled ? 'Döngüyü Durdur' : 'A–B Döngüyü Başlat');
        }
        if (abBadge) {
          if (st.enabled && st.start !== null && st.end !== null) {
            abBadge.textContent = `A–B ${H.formatTimeSec(st.start)}–${H.formatTimeSec(st.end)}`;
            abBadge.classList.add('active');
          } else {
            abBadge.textContent = '';
            abBadge.classList.remove('active');
          }
        }
        document.getElementById('oer-btn-loop')?.classList.toggle('active', Boolean(st.enabled || (v && v.loop)));
      };

      abWrap.querySelector('#oer-ab-a-now').addEventListener('click', () => {
        const v = getVideo();
        if (!v) return;
        const r = abLoop.setStart(v.currentTime);
        if (r.ok) {
          abInputA.value = H.formatTimeSec(r.state.start);
          syncABLoopUI();
          showToast(`A: ${H.formatTimeSec(r.state.start)}`);
        }
      });

      abWrap.querySelector('#oer-ab-b-now').addEventListener('click', () => {
        const v = getVideo();
        if (!v) return;
        const r = abLoop.setEnd(v.currentTime);
        if (r.ok) {
          abInputA.value = H.formatTimeSec(r.state.start);
          abInputB.value = H.formatTimeSec(r.state.end);
          if (!r.state.enabled) {
            abLoop.toggle(true);
            v.currentTime = r.state.start;
          }
          syncABLoopUI();
          showToast(`A–B: ${H.formatTimeSec(r.state.start)}–${H.formatTimeSec(r.state.end)}`);
        } else {
          showToast('B noktası A’dan büyük olmalı');
        }
      });

      abToggleBtn.addEventListener('click', () => {
        const st = abLoop.getState();
        if (st.enabled) {
          abLoop.toggle(false);
          syncABLoopUI();
          showToast('A–B Döngü kapalı');
          return;
        }
        const rawA = abInputA.value.trim();
        const rawB = abInputB.value.trim();
        if (rawA || rawB) {
          const r = abLoop.setRange(rawA || '0', rawB);
          if (!r.ok) {
            showToast(r.reason === 'end_before_start' ? 'B noktası A’dan büyük olmalı' : 'Önce geçerli A ve B noktası seçin');
            return;
          }
        }
        const toggled = abLoop.toggle(true);
        if (toggled.ok) {
          const v = getVideo();
          if (v) v.currentTime = toggled.state.start;
          syncABLoopUI();
          showToast('A–B Döngü aktif');
        } else {
          showToast('Önce geçerli A ve B noktası seçin');
        }
      });

      abResetBtn.addEventListener('click', () => {
        abLoop.reset();
        abInputA.value = '';
        abInputB.value = '';
        syncABLoopUI();
        showToast('A–B sıfırlandı');
      });

      rightGroup.appendChild(makeBtn('oer-btn-dim', 'moon', 'Odak Modu (Çevreyi Yumuşat)', (b) => {
        ytPrefs.focusDim = !ytPrefs.focusDim;
        document.body.classList.toggle('oer-focus-dim', ytPrefs.focusDim);
        b.classList.toggle('active', ytPrefs.focusDim);
      }));
      rightGroup.appendChild(makeBtn('oer-btn-cinema', 'bulb', 'Sinema Modu (Işıkları Kapat)', (b) => {
        ytPrefs.cinema = !ytPrefs.cinema;
        document.getElementById('oer-cinema-backdrop')?.classList.toggle('active', ytPrefs.cinema);
        document.body.classList.toggle('oer-cinema-on', ytPrefs.cinema);
        b.classList.toggle('active', ytPrefs.cinema);
      }));
      rightGroup.appendChild(makeBtn('oer-btn-pip', 'pip', 'Resim İçinde Resim (PiP)', async (b) => {
        const v = getVideo();
        if (!v) return;
        try {
          if (document.pictureInPictureElement) { await document.exitPictureInPicture(); b.classList.remove('active'); }
          else { await v.requestPictureInPicture(); b.classList.add('active'); }
        } catch {}
      }));
      rightGroup.appendChild(makeBtn('oer-btn-float', 'float', 'Yüzen Mini Oynatıcı (Kaydırırken)', (b) => {
        ytPrefs.floating = !ytPrefs.floating;
        b.classList.toggle('active', ytPrefs.floating);
        if (!ytPrefs.floating) document.getElementById('movie_player')?.classList.remove('oer-floating-player');
        showToast(ytPrefs.floating ? 'Yüzen oynatıcı açık' : 'Yüzen oynatıcı kapalı');
      }));
      rightGroup.appendChild(makeBtn('oer-btn-loop', 'loop', 'Gelişmiş Tekrarlayıcı (Loop / A–B)', () => {
        closeAllPops(loopPop); loopPop.classList.toggle('open');
      }));
      rightGroup.appendChild(abBadge);

      const sepMid = document.createElement('span');
      sepMid.className = 'oer-yt-sep';
      rightGroup.appendChild(sepMid);

      const wheelBtn = makeBtn('oer-btn-wheel', 'wheel', 'Fare Tekerleği ile Ses', (b) => {
        ytPrefs.wheelVolume = !ytPrefs.wheelVolume;
        api.storage.local.set({oerWheel:ytPrefs.wheelVolume});
        b.classList.toggle('active', ytPrefs.wheelVolume);
        showToast(ytPrefs.wheelVolume ? 'Tekerlek sesi açık' : 'Tekerlek sesi kapalı');
      });
      if (ytPrefs.wheelVolume) wheelBtn.classList.add('active');
      rightGroup.appendChild(wheelBtn);

      rightGroup.appendChild(makeBtn('oer-btn-nocomm', 'noComm', 'Yorumlar Bölümünü Gizle', (b) => {
        ytPrefs.hideComments = !ytPrefs.hideComments;
        document.body.classList.toggle('oer-hide-comments', ytPrefs.hideComments);
        b.classList.toggle('active', ytPrefs.hideComments);
        showToast(ytPrefs.hideComments ? 'Yorumlar gizlendi' : 'Yorumlar gösteriliyor');
      }));

      rightGroup.appendChild(makeBtn('oer-btn-blur', 'tabPaus', 'Sekmeden Çıkınca Duraklat', (b) => {
        ytPrefs.pauseOnBlur = !ytPrefs.pauseOnBlur;
        b.classList.toggle('active', ytPrefs.pauseOnBlur);
        showToast(ytPrefs.pauseOnBlur ? 'Sekme dışı duraklatma açık' : 'Sekme dışı duraklatma kapalı');
      }));

      rightGroup.appendChild(makeBtn('oer-btn-search', 'search', 'Video İzlerken Hızlı Arama', () => {
        const input = document.querySelector('input#search, input[name="search_query"]');
        if (input) { input.focus(); input.select(); }
      }));

      const speeds = [1, 1.25, 1.5, 2, 0.75];
      const sponsor = document.createElement('button');
      sponsor.type='button';
      sponsor.id='oer-btn-sponsor';
      sponsor.className='oer-yt-speed-btn';
      sponsor.textContent='Sponsor';
      sponsor.title='SponsorBlock ile sponsor bölümlerini otomatik atla';
      sponsor.classList.toggle('active',sponsorEnabled);
      sponsor.onclick = async e=>{
        e.stopPropagation();
        sponsorEnabled=!sponsorEnabled;
        currentVideo='';
        ranges=[];
        syncControls();
        await api.storage.local.set({oerSponsor:sponsorEnabled});
        await refreshSponsors(true);
      };
      rightGroup.appendChild(sponsor);
      const speedBtn = document.createElement('button');
      speedBtn.type = 'button';
      speedBtn.id = 'oer-btn-speed';
      speedBtn.className = 'oer-yt-speed-btn';
      speedBtn.textContent = preferredRate+'x';
      speedBtn.classList.toggle('active',preferredRate!==1);
      speedBtn.setAttribute('data-tip', 'Oynatma Hızı (1x / 1.25x / 1.5x / 2x / 0.75x)');
      speedBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const spIdx = (speeds.indexOf(preferredRate) + 1) % speeds.length;
        const sp = speeds[spIdx];
        preferredRate = sp;
        hasRate = true;
        api.storage.local.set({oerRate:sp});
        const v = getVideo();
        if (v) v.playbackRate = sp;
        speedBtn.textContent = `${sp}x`;
        speedBtn.classList.toggle('active', sp !== 1);
        showToast(`Hız: ${sp}x`);
      });
      rightGroup.appendChild(speedBtn);

      const sep = document.createElement('span');
      sep.className = 'oer-yt-sep';
      rightGroup.appendChild(sep);

      const compactBtn = makeBtn('oer-btn-compact', 'close', 'Kompakt Moda Geç', () => {
        ytPrefs.compact = !ytPrefs.compact;
        dock.classList.toggle('compact', ytPrefs.compact);
        leftGroup.style.display = ytPrefs.compact ? 'none' : 'flex';
        Array.from(rightGroup.children).forEach((el) => {
          if (el !== compactBtn) el.style.display = ytPrefs.compact ? 'none' : '';
        });
        compactBtn.innerHTML = ytPrefs.compact ? ICONS.expand : ICONS.close;
        compactBtn.setAttribute('data-tip', ytPrefs.compact ? 'OER Çubuğunu Göster' : 'Kompakt Moda Geç');
      });
      rightGroup.appendChild(compactBtn);
      rightGroup.appendChild(loopPop);

      dock.appendChild(leftGroup);
      dock.appendChild(rightGroup);
      playerAnchor.parentNode.insertBefore(dock, playerAnchor.nextSibling);
    }

    setInterval(mountYTDock, 1200);
    mountYTDock();
  }

  // =========================================================================
  // 3) Vimeo, Facebook, LinkedIn, Behance, TikTok, Pinterest, Reddit, Twitch
  //    (X/Twitter ve Instagram kendi gönderi altı butonlarını kullanır — Madde 5)
  // =========================================================================
  const EXTRA_SITES = [
    { re: /(^|\.)vimeo\.com$/i,                     name: 'Vimeo',       site: 'vimeo' },
    { re: /(^|\.)(facebook\.com|fb\.watch)$/i,      name: 'Facebook',    site: 'facebook' },
    { re: /(^|\.)linkedin\.com$/i,                  name: 'LinkedIn',    site: 'linkedin' },
    { re: /(^|\.)behance\.net$/i,                   name: 'Behance',     site: 'behance' },
    { re: /(^|\.)tiktok\.com$/i,                    name: 'TikTok',      site: 'tiktok' },
    { re: /(^|\.)(pinterest\.com|pin\.it)$/i,       name: 'Pinterest',   site: 'pinterest' },
    { re: /(^|\.)reddit\.com$/i,                    name: 'Reddit',      site: 'reddit' },
    { re: /(^|\.)twitch\.tv$/i,                     name: 'Twitch',      site: 'twitch' }
  ];

  const matchedSite = window === window.top ? EXTRA_SITES.find((s) => s.re.test(location.hostname)) : null;
  if (matchedSite) {
    injectOERStyles();

    function buildSocialPopup() {
      if (document.getElementById('oer-social-float-wrap')) return;
      const wrap = document.createElement('div');
      wrap.id = 'oer-social-float-wrap';
      wrap.className = 'oer-float-wrap';

      const card = document.createElement('div');
      card.id = 'oer-social-popup-card';
      card.className = 'oer-popup-card';

      const trig = document.createElement('button');
      trig.type = 'button';
      trig.className = 'oer-btn';
      trig.textContent = `⬇ OER · ${matchedSite.name}`;

      function renderCardOptions() {
        const mediaInfo = H.detectMediaType({ url: location.href, element: document.body, hostname: location.hostname, site: matchedSite.site });
        const spec = H.getDownloadMenuSpec(mediaInfo, { site: matchedSite.site, siteName: matchedSite.name, isTurkish: OER_IS_TR });
        trig.textContent = `⬇ ${spec.triggerLabel}`;

        card.replaceChildren();
        const head = document.createElement('div');
        head.className = 'oer-popup-head';
        const titleEl = document.createElement('span');
        titleEl.className = 'oer-popup-title';
        titleEl.textContent = spec.title;
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'oer-popup-close';
        closeBtn.title = OER_IS_TR ? 'Kapat' : 'Close';
        closeBtn.textContent = '✕';
        closeBtn.addEventListener('click', () => card.classList.remove('open'));
        head.appendChild(titleEl);
        head.appendChild(closeBtn);
        card.appendChild(head);

        const sub = document.createElement('div');
        sub.className = 'oer-popup-sub';
        sub.textContent = OER_IS_TR ? 'Tarayıcı oturumun otomatik kullanılır.' : 'Your browser session is used automatically.';
        card.appendChild(sub);

        const statusEl = document.createElement('div');
        statusEl.className = 'oer-popup-status';

        spec.options.forEach((opt) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'oer-opt-btn';
          const lbl = document.createElement('span');
          lbl.textContent = opt.label;
          const tag = document.createElement('span');
          tag.className = 'oer-opt-tag';
          tag.textContent = opt.tag;
          b.appendChild(lbl);
          b.appendChild(tag);
          b.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const dlUrl = (opt.useDirectPhotoUrl && mediaInfo.directPhotoUrl) ? mediaInfo.directPhotoUrl : location.href;
            sendDownload({
              type: 'download', url: dlUrl, referer: location.href,
              kind: opt.kind, ...(opt.options ? { options: opt.options } : {})
            }, (msg) => { statusEl.textContent = oerT(msg); setTimeout(() => { statusEl.textContent = ''; }, 2800); });
          });
          card.appendChild(b);
        });
        card.appendChild(statusEl);
      }

      trig.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (!card.classList.contains('open')) renderCardOptions();
        card.classList.toggle('open');
      });

      wrap.appendChild(card);
      wrap.appendChild(trig);
      document.body.appendChild(wrap);
    }

    setInterval(buildSocialPopup, 1800);
    buildSocialPopup();
  }
})();
