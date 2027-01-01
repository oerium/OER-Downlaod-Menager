// OER Download Manager — Shared pure helpers for content script & unit tests
// Covers:
//   - Item 5:  X/Twitter & Instagram per-post URL extraction and anchored popup positioning
//   - Item 17: Safe playback/volume helpers (never lowers/clamps volume automatically)
//   - Item 18: Smart photo vs video vs mixed media detection & localized menu specs
//   - Item 19: YouTube A-B Loop state machine & time utilities
(function (root) {
  'use strict';

  // =========================================================================
  // 1) Item 17 — Audio-Safe Playback & Explicit Wheel Volume Helpers
  // =========================================================================

  /**
   * Applies only explicit playback rate preference.
   * NEVER reads, writes, clamps, or alters video.volume or video.muted.
   */
  function applyPlaybackPreferences(video, opts) {
    if (!video || !opts || opts.inAd) return false;
    if (opts.hasRate && Number.isFinite(opts.preferredRate) && opts.preferredRate >= 0.25 && opts.preferredRate <= 4) {
      if (video.playbackRate !== opts.preferredRate) {
        video.playbackRate = opts.preferredRate;
        return true;
      }
    }
    return false;
  }

  /**
   * Adjusts volume ONLY on an explicit user mouse wheel gesture over the player
   * AND ONLY when wheelVolumeEnabled === true.
   * When disabled, returns null and NEVER touches video.volume or video.muted.
   */
  function handleWheelVolumeEvent(video, opts) {
    if (!video || !opts) return null;
    if (opts.wheelVolumeEnabled !== true) return null;
    if (!opts.isOnWatchPage || !opts.insidePlayer) return null;
    if (!Number.isFinite(opts.deltaY) || opts.deltaY === 0) return null;
    const step = Number.isFinite(opts.step) ? opts.step : 0.05;
    const delta = opts.deltaY < 0 ? step : -step;
    const current = Number.isFinite(video.volume) ? video.volume : 1;
    const next = Math.round(Math.max(0, Math.min(1, current + delta)) * 100) / 100;
    video.volume = next;
    return next;
  }

  // =========================================================================
  // 2) Item 19 — YouTube A-B Loop Controller & Time Utilities
  // =========================================================================

  function parseTimeSec(input) {
    if (input === null || input === undefined) return null;
    if (typeof input === 'number') {
      return Number.isFinite(input) && input >= 0 ? input : null;
    }
    const raw = String(input).trim();
    if (!raw) return null;
    // Allow "1.30" only when user typed dot as separator? Be careful: "12.5" is 12.5 seconds.
    const parts = raw.split(':').map((p) => Number(p.trim()));
    if (!parts.length || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  function formatTimeSec(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function createABLoopController() {
    const state = {
      enabled: false,
      start: null,
      end: null,
      videoId: null
    };

    function getState() {
      return {
        enabled: state.enabled,
        start: state.start,
        end: state.end,
        videoId: state.videoId
      };
    }

    function setStart(sec) {
      const val = parseTimeSec(sec);
      if (val === null) return { ok: false, reason: 'invalid_start' };
      state.start = val;
      if (state.end !== null && state.end <= state.start) {
        state.end = null;
        state.enabled = false;
      }
      return { ok: true, state: getState() };
    }

    function setEnd(sec) {
      const val = parseTimeSec(sec);
      if (val === null) return { ok: false, reason: 'invalid_end' };
      if (state.start === null) state.start = 0;
      if (val <= state.start) return { ok: false, reason: 'end_before_start' };
      state.end = val;
      return { ok: true, state: getState() };
    }

    function setRange(startSec, endSec) {
      const a = parseTimeSec(startSec);
      const b = parseTimeSec(endSec);
      if (a === null || b === null) return { ok: false, reason: 'invalid_range' };
      if (b <= a) return { ok: false, reason: 'end_before_start' };
      state.start = a;
      state.end = b;
      return { ok: true, state: getState() };
    }

    function toggle(forceValue) {
      if (forceValue === false || (forceValue === undefined && state.enabled)) {
        state.enabled = false;
        return { ok: true, enabled: false, state: getState() };
      }
      if (state.start === null || state.end === null || state.end <= state.start) {
        state.enabled = false;
        return { ok: false, reason: 'incomplete_range', enabled: false, state: getState() };
      }
      state.enabled = true;
      return { ok: true, enabled: true, state: getState() };
    }

    function reset() {
      state.enabled = false;
      state.start = null;
      state.end = null;
      return getState();
    }

    function onVideoChange(newVideoId) {
      const id = newVideoId || '';
      if (state.videoId !== null && id !== state.videoId) {
        reset();
      }
      state.videoId = id;
      return getState();
    }

    function handleTimeUpdate(video) {
      if (!state.enabled || state.start === null || state.end === null || state.end <= state.start) return false;
      if (!video || video.seeking) return false;
      const t = video.currentTime;
      if (!Number.isFinite(t)) return false;
      if (t >= state.end || t < state.start) {
        video.currentTime = state.start;
        return true;
      }
      return false;
    }

    return {
      getState,
      setStart,
      setEnd,
      setRange,
      toggle,
      reset,
      onVideoChange,
      handleTimeUpdate
    };
  }

  // =========================================================================
  // 3) Item 18 — Smart Media Type Detection (Photo vs Video vs Mixed)
  // =========================================================================

  const PHOTO_EXT_RE = /\.(jpe?g|png|webp|avif|bmp|heic|tiff?)(\?|#|$)/i;
  const VIDEO_EXT_RE = /\.(mp4|m4v|webm|mkv|mov|avi|flv|m3u8|mpd)(\?|#|$)/i;

  function safeQueryAll(el, selector) {
    if (!el || typeof el.querySelectorAll !== 'function') return [];
    try { return Array.from(el.querySelectorAll(selector)); } catch { return []; }
  }

  function safeQuery(el, selector) {
    if (!el || typeof el.querySelector !== 'function') return null;
    try { return el.querySelector(selector); } catch { return null; }
  }

  function getAttr(el, name) {
    if (!el) return '';
    if (typeof el.getAttribute === 'function') {
      const v = el.getAttribute(name);
      if (v !== null && v !== undefined) return String(v);
    }
    return el[name] !== undefined && el[name] !== null ? String(el[name]) : '';
  }

  function normalizeTwitterPhotoUrl(src) {
    if (!src) return null;
    try {
      const u = new URL(src);
      if (/(^|\.)pbs\.twimg\.com$/i.test(u.hostname) && u.pathname.includes('/media/')) {
        u.searchParams.set('name', 'orig');
        return u.toString();
      }
    } catch {}
    return src;
  }

  function isLikelyAvatarImage(img) {
    const src = (getAttr(img, 'src') || '').toLowerCase();
    const alt = (getAttr(img, 'alt') || '').toLowerCase();
    if (!src || src.startsWith('data:image/svg')) return true;
    if (src.includes('profile_images') || src.includes('profile_banners') || src.includes('/emoji/')) return true;
    if (alt.includes('profile picture') || alt.includes('profil fotoğrafı') || alt.includes('avatar')) return true;
    const w = Number(img.naturalWidth || img.width || getAttr(img, 'width') || 0);
    const h = Number(img.naturalHeight || img.height || getAttr(img, 'height') || 0);
    if ((w > 0 && w < 120) || (h > 0 && h < 120)) return true;
    return false;
  }

  function detectSiteFromHost(hostname) {
    const h = String(hostname || '').toLowerCase().replace(/^www\./, '');
    if (h === 'x.com' || h.endsWith('.x.com') || h === 'twitter.com' || h.endsWith('.twitter.com')) return 'twitter';
    if (h === 'instagram.com' || h.endsWith('.instagram.com') || h === 'instagr.am') return 'instagram';
    if (h === 'youtube.com' || h.endsWith('.youtube.com') || h === 'youtu.be') return 'youtube';
    if (h === 'pinterest.com' || h.endsWith('.pinterest.com') || h === 'pin.it') return 'pinterest';
    if (h === 'behance.net' || h.endsWith('.behance.net')) return 'behance';
    if (h === 'tiktok.com' || h.endsWith('.tiktok.com')) return 'tiktok';
    if (h === 'reddit.com' || h.endsWith('.reddit.com')) return 'reddit';
    if (h === 'vimeo.com' || h.endsWith('.vimeo.com')) return 'vimeo';
    if (h === 'facebook.com' || h.endsWith('.facebook.com') || h === 'fb.watch') return 'facebook';
    if (h === 'linkedin.com' || h.endsWith('.linkedin.com')) return 'linkedin';
    if (h === 'twitch.tv' || h.endsWith('.twitch.tv')) return 'twitch';
    return 'web';
  }

  function detectMediaType(input) {
    const opts = input || {};
    const urlStr = String(opts.url || '');
    let host = String(opts.hostname || '');
    if (!host && urlStr) {
      try { host = new URL(urlStr).hostname; } catch {}
    }
    const site = opts.site || detectSiteFromHost(host);
    const el = opts.element || null;

    let hasVideo = false;
    let hasPhoto = false;
    let isCarousel = false;
    let directPhotoUrl = null;

    // 1) Direct file URL check
    if (VIDEO_EXT_RE.test(urlStr)) hasVideo = true;
    if (PHOTO_EXT_RE.test(urlStr) && !urlStr.includes('video_thumb')) {
      hasPhoto = true;
      directPhotoUrl = normalizeTwitterPhotoUrl(urlStr);
    }

    // 2) Site-specific URL hints
    if (site === 'youtube') {
      if (!hasPhoto) hasVideo = true;
    } else if (site === 'twitter') {
      if (/\/video\/\d+/i.test(urlStr)) hasVideo = true;
      if (/\/photo\/\d+/i.test(urlStr)) hasPhoto = true;
    } else if (site === 'instagram') {
      if (/\/(reel|reels|tv)\//i.test(urlStr)) hasVideo = true;
    } else if (site === 'tiktok' || site === 'vimeo' || site === 'twitch') {
      hasVideo = true;
    }

    // 3) DOM inspection (when an element/post container is provided)
    if (el) {
      const videos = safeQueryAll(el, 'video, [data-testid="videoPlayer"], [data-testid="videoComponent"], [data-testid="playButton"]');
      if (videos.length > 0) hasVideo = true;

      if (site === 'twitter') {
        const videoThumbs = safeQueryAll(el, 'img[src*="ext_tw_video_thumb"], img[src*="amplify_video_thumb"], img[src*="tweet_video_thumb"]');
        if (videoThumbs.length > 0) hasVideo = true;

        const photoNodes = safeQueryAll(el, '[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media"]');
        const realPhotos = photoNodes.filter((img) => {
          const src = (getAttr(img, 'src') || '').toLowerCase();
          if (src.includes('video_thumb')) return false;
          if (typeof img.closest === 'function' && img.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) return false;
          return true;
        });
        if (realPhotos.length > 0) {
          hasPhoto = true;
          directPhotoUrl = directPhotoUrl || normalizeTwitterPhotoUrl(getAttr(realPhotos[0], 'src'));
          if (realPhotos.length > 1) isCarousel = true;
        }
      } else if (site === 'instagram') {
        const reelIcons = safeQueryAll(el, 'svg[aria-label*="Reel"], svg[aria-label*="Video"], [aria-label*="Play"]');
        if (reelIcons.length > 0) hasVideo = true;

        const nextBtns = safeQueryAll(el, 'button[aria-label*="Next"], button[aria-label*="İleri"], button[aria-label*="Sonraki"]');
        if (nextBtns.length > 0) isCarousel = true;

        const imgs = safeQueryAll(el, 'img').filter((img) => !isLikelyAvatarImage(img));
        if (imgs.length > 0) {
          // If the only img is a video poster right next to a <video> with no carousel, don't treat it as a mixed photo
          const nonPosterImgs = imgs.filter((img) => {
            const src = (getAttr(img, 'src') || '').toLowerCase();
            if (hasVideo && !isCarousel && (src.includes('video') || videos.length > 0)) return false;
            return true;
          });
          if (nonPosterImgs.length > 0) {
            hasPhoto = true;
            directPhotoUrl = directPhotoUrl || getAttr(nonPosterImgs[0], 'src');
            if (nonPosterImgs.length > 1) isCarousel = true;
          }
        }
      } else {
        // Generic web / Pinterest / Behance / Reddit / Facebook / LinkedIn
        const imgs = safeQueryAll(el, 'img').filter((img) => !isLikelyAvatarImage(img));
        if (imgs.length > 0 && (!hasVideo || imgs.length > 1)) {
          hasPhoto = true;
          directPhotoUrl = directPhotoUrl || getAttr(imgs[0], 'src');
          if (imgs.length > 1) isCarousel = true;
        }
      }
    }

    let kind = 'unknown';
    if (hasVideo && hasPhoto) kind = 'mixed';
    else if (hasVideo) kind = 'video';
    else if (hasPhoto) kind = 'photo';

    return { kind, site, hasPhoto, hasVideo, isCarousel, directPhotoUrl };
  }

  /**
   * Builds localized trigger label + popup menu options tailored to the detected media type.
   */
  function getDownloadMenuSpec(mediaInfo, opts) {
    const info = mediaInfo || { kind: 'unknown', site: 'web', isCarousel: false };
    const isTr = opts && opts.isTurkish !== undefined ? Boolean(opts.isTurkish) : true;
    const site = (opts && opts.site) || info.site || 'web';
    const siteName = (opts && opts.siteName) || (site === 'twitter' ? 'X / Twitter' : site === 'instagram' ? 'Instagram' : 'OER');
    const L = (tr, en) => (isTr ? tr : en);

    if (info.kind === 'photo') {
      const options = [];
      if (site === 'instagram') {
        options.push({
          label: L('Fotoğraf İndir', 'Download Photo'),
          tag: info.isCarousel ? L('Galeri', 'Carousel') : L('Görsel', 'Photo'),
          kind: 'instagram',
          options: { instagramMode: 'post' }
        });
        if (info.isCarousel) {
          options.push({
            label: L('Tüm Albümü İndir', 'Download Full Album'),
            tag: 'HD',
            kind: 'instagram',
            options: { instagramMode: 'auto' }
          });
        }
      } else {
        options.push({
          label: L('Fotoğraf İndir', 'Download Photo'),
          tag: L('Görsel', 'Photo'),
          kind: info.directPhotoUrl ? 'file' : 'instagram',
          useDirectPhotoUrl: Boolean(info.directPhotoUrl),
          options: info.directPhotoUrl ? undefined : { instagramMode: 'gallery' }
        });
        if (info.isCarousel || site === 'twitter') {
          options.push({
            label: L('Fotoğraf / Galeri İndir', 'Download Photo / Gallery'),
            tag: L('Tümü', 'All'),
            kind: 'instagram',
            options: { instagramMode: 'gallery' }
          });
        }
      }
      return {
        mediaKind: 'photo',
        triggerLabel: L('Fotoğraf İndir', 'Download Photo'),
        title: `OER · ${siteName} — ${L('Fotoğraf İndir', 'Download Photo')}`,
        options
      };
    }

    if (info.kind === 'video') {
      const options = site === 'instagram'
        ? [
            { label: L('Video İndir', 'Download Video'), tag: 'HD MP4', kind: 'instagram', options: { instagramMode: 'reel' } },
            { label: L('Video İndir (1080p)', 'Download Video (1080p)'), tag: 'MP4', kind: 'video', options: { maxHeight: 1080 } },
            { label: L('Yalnızca Ses İndir', 'Download Audio Only'), tag: 'MP3', kind: 'video', options: { audioFormat: 'mp3' } }
          ]
        : [
            { label: L('Video İndir', 'Download Video'), tag: 'HD MP4', kind: 'video', options: { maxHeight: 2160 } },
            { label: L('Video İndir (1080p)', 'Download Video (1080p)'), tag: 'MP4', kind: 'video', options: { maxHeight: 1080 } },
            { label: L('Yalnızca Ses İndir', 'Download Audio Only'), tag: 'MP3', kind: 'video', options: { audioFormat: 'mp3' } }
          ];
      return {
        mediaKind: 'video',
        triggerLabel: L('Video İndir', 'Download Video'),
        title: `OER · ${siteName} — ${L('Video İndir', 'Download Video')}`,
        options
      };
    }

    if (info.kind === 'mixed') {
      const options = [
        {
          label: L('Video İndir', 'Download Video'),
          tag: 'HD MP4',
          kind: site === 'instagram' ? 'instagram' : 'video',
          options: site === 'instagram' ? { instagramMode: 'reel' } : { maxHeight: 2160 }
        },
        {
          label: L('Fotoğraf İndir', 'Download Photo'),
          tag: L('Görsel', 'Photo'),
          kind: 'instagram',
          options: { instagramMode: site === 'instagram' ? 'post' : 'gallery' }
        },
        {
          label: L('Yalnızca Ses İndir', 'Download Audio Only'),
          tag: 'MP3',
          kind: 'video',
          options: { audioFormat: 'mp3' }
        }
      ];
      return {
        mediaKind: 'mixed',
        triggerLabel: L('Medya İndir', 'Download Media'),
        title: `OER · ${siteName}`,
        options
      };
    }

    // Fallback when media type could not be determined yet
    const galleryFirst = site === 'pinterest' || site === 'behance';
    const options = galleryFirst
      ? [
          { label: L('Fotoğraf İndir', 'Download Photo'), tag: L('Görsel', 'Photo'), kind: 'instagram', options: { instagramMode: 'gallery' } },
          { label: L('Video İndir', 'Download Video'), tag: 'HD MP4', kind: 'video', options: { maxHeight: 2160 } },
          { label: L('Yalnızca Ses İndir', 'Download Audio Only'), tag: 'MP3', kind: 'video', options: { audioFormat: 'mp3' } }
        ]
      : [
          { label: L('Video İndir', 'Download Video'), tag: 'HD MP4', kind: 'video', options: { maxHeight: 2160 } },
          { label: L('Fotoğraf İndir', 'Download Photo'), tag: L('Görsel', 'Photo'), kind: 'instagram', options: { instagramMode: site === 'instagram' ? 'post' : 'gallery' } },
          { label: L('Yalnızca Ses İndir', 'Download Audio Only'), tag: 'MP3', kind: 'video', options: { audioFormat: 'mp3' } }
        ];
    return {
      mediaKind: 'unknown',
      triggerLabel: galleryFirst ? L('Fotoğraf İndir', 'Download Photo') : L('İndir', 'Download'),
      title: `OER · ${siteName}`,
      options
    };
  }

  // =========================================================================
  // 4) Item 5 — Per-Post URL Extraction & Anchored Popup Positioning
  // =========================================================================

  function extractPostUrl(postEl, opts) {
    const site = (opts && opts.site) || 'web';
    const fallbackUrl = (opts && opts.fallbackUrl) || '';
    const origin = (opts && opts.origin) || (site === 'twitter' ? 'https://x.com' : site === 'instagram' ? 'https://www.instagram.com' : '');

    const toAbs = (href) => {
      if (!href) return '';
      if (/^https?:\/\//i.test(href)) return href;
      if (origin && href.startsWith('/')) return origin + href;
      return href;
    };

    if (postEl) {
      if (site === 'twitter') {
        // Prefer the link wrapping <time> so quoted tweets don't steal the parent tweet URL
        const timeEl = safeQuery(postEl, 'time');
        const timeLink = timeEl && typeof timeEl.closest === 'function' ? timeEl.closest('a[href*="/status/"]') : null;
        const statusLink = timeLink || safeQuery(postEl, 'a[href*="/status/"]');
        if (statusLink) {
          const abs = toAbs(getAttr(statusLink, 'href'));
          const m = abs.match(/^(https?:\/\/[^/]+\/[^/]+\/status\/\d+)/i);
          if (m) return m[1];
          if (abs) return abs;
        }
      } else if (site === 'instagram') {
        const isValidIgMediaPath = (p) => {
          if (!p) return false;
          if (/\/reels\/audio\//i.test(p) || /\/audio\//i.test(p) || /\/liked_by\b/i.test(p)) return false;
          return /^\/(?:[^/]+\/)?(p|reel|tv)\/[A-Za-z0-9_-]{5,}/i.test(p) || /^\/stories\/[^/]+\/\d+/i.test(p);
        };
        const extractValid = (el) => {
          const abs = toAbs(getAttr(el, 'href'));
          if (!abs) return '';
          const clean = abs.split(/[?#]/)[0];
          const pathOnly = clean.replace(/^https?:\/\/[^/]+/i, '');
          return isValidIgMediaPath(pathOnly) ? clean : '';
        };
        // 1. Prefer the link wrapping <time> (always points to the actual post/reel, never the audio credit)
        const timeEl = safeQuery(postEl, 'time');
        const timeLink = timeEl && typeof timeEl.closest === 'function' ? timeEl.closest('a[href]') : null;
        const fromTime = timeLink ? extractValid(timeLink) : '';
        if (fromTime) return fromTime;
        // 2. Otherwise scan all links inside postEl, skipping /reels/audio/
        const allLinks = safeQueryAll(postEl, 'a[href*="/p/"], a[href*="/reel/"], a[href*="/tv/"], a[href*="/stories/"]');
        for (let i = 0; i < allLinks.length; i++) {
          const valid = extractValid(allLinks[i]);
          if (valid) return valid;
        }
      }
    }
    return fallbackUrl;
  }

  function computeAnchoredPosition(triggerRect, cardSize, viewport) {
    const margin = 8;
    const vw = (viewport && viewport.width) || 1280;
    const vh = (viewport && viewport.height) || 800;
    const cw = (cardSize && cardSize.width) || 268;
    const ch = (cardSize && cardSize.height) || 210;

    let left = triggerRect.left;
    if (left + cw + margin > vw) {
      left = Math.max(margin, triggerRect.right - cw);
    }
    left = Math.max(margin, Math.min(left, vw - cw - margin));

    // Prefer opening below the button; if not enough room below, open above
    let top = triggerRect.bottom + 6;
    if (top + ch + margin > vh && triggerRect.top - ch - 6 >= margin) {
      top = triggerRect.top - ch - 6;
    }
    top = Math.max(margin, Math.min(top, vh - ch - margin));

    return { left: Math.round(left), top: Math.round(top) };
  }

  const exportsObj = {
    applyPlaybackPreferences,
    handleWheelVolumeEvent,
    parseTimeSec,
    formatTimeSec,
    createABLoopController,
    detectSiteFromHost,
    detectMediaType,
    getDownloadMenuSpec,
    extractPostUrl,
    computeAnchoredPosition
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.OERHelpers = exportsObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
