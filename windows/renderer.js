'use strict';

const ACCENT_THEMES = [
  { id: 'emerald', tr: 'Zümrüt', en: 'Emerald', c1: '#33d99e', c2: '#0fb880' },
  { id: 'ocean', tr: 'Okyanus', en: 'Ocean', c1: '#38bdf8', c2: '#0da6e8' },
  { id: 'violet', tr: 'Gece Moru', en: 'Violet', c1: '#a68cfa', c2: '#8c5cf5' },
  { id: 'coral', tr: 'Mercan', en: 'Coral', c1: '#fa913d', c2: '#fa7317' },
  { id: 'rose', tr: 'Gül', en: 'Rose', c1: '#f573b5', c2: '#ed4799' },
  { id: 'amber', tr: 'Kehribar', en: 'Amber', c1: '#facc14', c2: '#ebb308' },
  { id: 'ruby', tr: 'Yakut', en: 'Ruby', c1: '#f77070', c2: '#f04545' },
  { id: 'slate', tr: 'Grafit', en: 'Slate', c1: '#94a3b8', c2: '#63738c' }
];

const CAT_ICONS = {
  image: '🖼', music: '🎵', video: '🎬', apps: '📦', document: '📄', compressed: '🗜', other: '📁'
};

const I18N = {
  tr: {
    library: 'Kütüphane', all: 'Tümü', statusHeading: 'Durum', finished: 'Tamamlananlar', unfinished: 'Devam Edenler',
    cat_image: 'Resimler', cat_music: 'Müzikler', cat_video: 'Videolar', cat_apps: 'Uygulamalar',
    cat_document: 'Belgeler', cat_compressed: 'Arşivler', cat_other: 'Diğer',
    tbAdd: 'URL Ekle', tbStart: 'Başlat', tbStop: 'Durdur', tbClear: 'Temizle', tbWizard: 'Eklenti Kur', settings: 'Ayarlar',
    installUpdateNow: 'Şimdi Güncelle ve Yeniden Başlat', later: 'Sonra',
    autoUpdateApp: 'Güncellemeleri arka planda indir, doğrula ve boşta kur',
    autoUpdateTools: 'Video motorlarını (yt-dlp, FFmpeg, Deno, gallery-dl) otomatik kur ve güncel tut',
    openWizardBtn: 'Kurulum Sihirbazını Aç…',
    wizBack: 'Geri', wizSkip: 'Bu Tarayıcıyı Atla', wizNext: 'İleri', wizNextBrowser: 'Sonraki Tarayıcı', wizFinish: 'Bitir',
    searchPlaceholder: 'Listede ara', active: 'Aktif', speed: 'Hız', done: 'Biten', newDownload: 'Yeni İndirme',
    bridgeSubOn: 'Tarayıcı Köprüsü Aktif · 10+ Platform', bridgeSubOff: 'Köprü hazırlanıyor...',
    sbBridgeOn: 'Tarayıcı köprüsü aktif (Port 48219)', sbBridgeOff: 'Tarayıcı köprüsü kapalı',
    colName: 'Ad', colSize: 'Boyut', colStatus: 'Durum', colSpeed: 'Hız', colEta: 'Kalan Süre', colDate: 'Tarih',
    emptyTitle: 'OER Download Manager Hazır',
    emptySub: 'YouTube, Instagram veya herhangi bir indirme bağlantısını buraya bırakın ya da Ctrl+N ile ekleyin.',
    noMatch: 'Aramanızla eşleşen indirme bulunamadı',
    badgeIg: '📷 Instagram Reels & Profil', badgeTurbo: '⚡ 16x Parçalı & Torrent',
    startFirst: 'İlk İndirmeyi Başlat (Ctrl+N)',
    download: 'İndir', dismiss: 'Kapat',
    addTitle: 'Yeni İndirme', pickTorrent: '📁 .torrent Seç…',
    addDesc: 'Her satıra bir HTTP(S), Instagram, YouTube, Playlist veya magnet bağlantısı yapıştırın.',
    igModeTitle: 'Instagram İndirme Modu', igAuto: 'Otomatik', igReel: 'Reels / Video', igPost: 'Fotoğraf / Carousel', igStories: 'Hikaye', igProfile: 'Tüm Profil',
    ytStudioTitle: 'YouTube & Video Stüdyo Seçenekleri', modeAuto: 'Otomatik', modeFile: 'Dosya', modeVideo: 'Video (MP4)', modeThumb: 'Kapak',
    qualityLabel: 'Kalite', qBest: 'En Yüksek', subLangLabel: 'Altyazı Dilleri',
    trimStartLabel: 'Başlangıç (Trim, örn. 01:15)', trimEndLabel: 'Bitiş (Trim, örn. 02:45)',
    includeSub: 'Altyazıyı (.srt) da indir', playlistOpt: 'Oynatma listesi (Playlist)',
    cancel: 'İptal', start: 'İndirmeyi Başlat',
    autoCloseDetail: 'Tamamlanınca pencereyi kapat', hideDetails: '<< Detayları Gizle', showDetails: 'Detayları Göster >>',
    settingsTitle: 'OER Download Manager Ayarları',
    tabGeneral: 'Genel', tabTypes: 'Dosya Türleri', tabBrowser: 'Tarayıcı Eklentileri', tabVideo: 'Video & Instagram', tabFeedback: 'Geri Bildirim',
    secAppearance: 'Görünüm ve Renk Teması', appearanceMode: 'Görünüm Modu', modeSystem: 'Sistem', modeLight: 'Açık', modeDark: 'Koyu', accentColor: 'Vurgu Rengi',
    secDownloads: 'İndirmeler ve Klasörleme', folderLabel: 'İndirme Klasörü', show: 'Göster', choose: 'Seç…',
    organizeCat: 'İndirmeleri kategori klasörlerine ayır (Arşivler, Resimler, Videolar, Müzikler, Belgeler…)',
    segmentsLabel: 'Parça Sayısı (1–16)', maxConcurrentLabel: 'Eşzamanlı İndirme (1–10)', speedLimitLabel: 'Hız Limiti (KB/s, 0 = Sınırsız)',
    watchClipboard: 'Panodaki indirilebilir bağlantıları otomatik algıla',
    showPopup: 'İndirme tamamlanınca pencere göster', notifyDone: 'Tamamlanınca sistem bildirimi gönder',
    secSystem: 'Sistem, Başlangıç & Magnet', openAtLogin: 'Windows açılışında otomatik başlat',
    minimizeToTray: 'Pencereyi kapatınca sistem tepsisinde arka planda çalış',
    setMagnetBtn: 'Magnet Bağlantıları İçin Varsayılan Yap',
    secSiteLogin: 'Site Girişi (Opsiyonel — Özel İçerikler İçin)', ytLoginBtn: 'YouTube Giriş…', igLoginBtn: 'Instagram Giriş…', clearLoginBtn: 'Temizle',
    secUpdates: 'Otomatik Güncelleme (SHA-256 Doğrulamalı)', checkUpdates: 'Güncelleme Kontrol Et',
    secCapture: 'Tarayıcıda Yakalanacak Dosya Grupları', customExtsLabel: 'Özel Uzantılar (virgülle ayırın)',
    secBrowserOnly: 'Yalnızca Tarayıcıda İndirilen Siteler',
    secExt: 'Chrome, Edge, Brave, Opera & Firefox Eklentisi',
    extHint: '"Eklenti Klasörünü Aç" butonuna tıklayın, ardından tarayıcınızda chrome://extensions sayfasında Geliştirici Modunu açıp "Paketlenmemiş öğe yükle" ile bu klasörü seçin.',
    openExtFolder: 'Eklenti Klasörünü Aç',
    secEngines: 'Video, Ses & Sosyal Medya Motorları',
    enginesHint: 'YouTube, Instagram ve 10+ platform için motorlar ilk indirmede otomatik kurulur veya aşağıdan tek tıkla güncellenebilir.',
    secVideoDefaults: 'Varsayılan Video Ayarları', defaultContainer: 'Kapsayıcı Format', defaultQuality: 'Varsayılan Çözünürlük', subtitleLangsLabel: 'Altyazı Dilleri',
    secFeedback: 'Geri Bildirim & Hata Raporu', fbType: 'Konu Türü', fbSubject: 'Başlık', fbMessage: 'Açıklama', fbSend: 'Raporu Gönder (GitHub Issues)',
    close: 'Kapat', save: 'Kaydet',
    states: { queued: 'Eklendi', probing: 'Bağlanıyor', downloading: 'İndiriliyor', paused: 'Duraklatıldı', completed: 'Tamamlandı', failed: 'Hata', cancelled: 'İptal' },
    ctxDetail: 'İndirme Penceresini Aç', ctxPause: 'Duraklat', ctxCancel: 'İptal', ctxResume: 'Devam Et / Yeniden Dene',
    ctxBrowser: 'Tarayıcıda İndir', ctxCopy: 'URL Kopyala', ctxOpen: 'Aç', ctxReveal: 'Klasörde Göster',
    ctxConvert: 'Hızlı Dönüştür (FFmpeg)', ctxRemove: 'Listeden Kaldır', ctxDelete: 'Dosyayı Sil ve Kaldır',
    installBtn: 'Kur / Güncelle', installingBtn: 'Kuruluyor…', installed: 'Kurulu', missing: 'Kurulu değil (otomatik kurulur)',
    langSwitch: "🌐 Dil: Türkçe (EN'ye geç)"
  },
  en: {
    library: 'Library', all: 'All', statusHeading: 'Status', finished: 'Finished', unfinished: 'Unfinished',
    cat_image: 'Images', cat_music: 'Music', cat_video: 'Videos', cat_apps: 'Apps',
    cat_document: 'Documents', cat_compressed: 'Archives', cat_other: 'Other',
    tbAdd: 'Add URL', tbStart: 'Start Queue', tbStop: 'Stop All', tbClear: 'Clear Finished', tbWizard: 'Setup Extension', settings: 'Settings',
    installUpdateNow: 'Install Update & Restart', later: 'Later',
    autoUpdateApp: 'Download and verify updates in the background and install when idle',
    autoUpdateTools: 'Automatically install and update video engines (yt-dlp, FFmpeg, Deno, gallery-dl)',
    openWizardBtn: 'Open Setup Wizard…',
    wizBack: 'Back', wizSkip: 'Skip This Browser', wizNext: 'Next', wizNextBrowser: 'Next Browser', wizFinish: 'Finish',
    searchPlaceholder: 'Search in the list', active: 'Active', speed: 'Speed', done: 'Done', newDownload: 'New Download',
    bridgeSubOn: 'Browser Bridge Active · 10+ Platforms', bridgeSubOff: 'Starting bridge...',
    sbBridgeOn: 'Browser bridge is running (Port 48219)', sbBridgeOff: 'Browser bridge offline',
    colName: 'Name', colSize: 'Size', colStatus: 'Status', colSpeed: 'Speed', colEta: 'Time Left', colDate: 'Date Added',
    emptyTitle: 'OER Download Manager Ready',
    emptySub: 'Drop a YouTube, Instagram, or direct download link here, or press Ctrl+N to add one.',
    noMatch: 'No matching downloads found',
    badgeIg: '📷 Instagram Reels & Profile', badgeTurbo: '⚡ 16x Multi-Part & Torrent',
    startFirst: 'Start First Download (Ctrl+N)',
    download: 'Download', dismiss: 'Dismiss',
    addTitle: 'New Download', pickTorrent: '📁 Pick .torrent…',
    addDesc: 'Paste one HTTP(S), Instagram, YouTube, Playlist or magnet link per line.',
    igModeTitle: 'Instagram Download Mode', igAuto: 'Auto', igReel: 'Reels / Video', igPost: 'Photo / Carousel', igStories: 'Stories', igProfile: 'Full Profile',
    ytStudioTitle: 'YouTube & Video Studio Options', modeAuto: 'Auto', modeFile: 'File', modeVideo: 'Video (MP4)', modeThumb: 'Cover',
    qualityLabel: 'Quality', qBest: 'Best', subLangLabel: 'Subtitle Languages',
    trimStartLabel: 'Start Time (Trim, e.g. 01:15)', trimEndLabel: 'End Time (Trim, e.g. 02:45)',
    includeSub: 'Also download subtitles (.srt)', playlistOpt: 'Download Playlist',
    cancel: 'Cancel', start: 'Start Download',
    autoCloseDetail: 'Close when completed', hideDetails: '<< Hide Details', showDetails: 'Show Details >>',
    settingsTitle: 'OER Download Manager Settings',
    tabGeneral: 'General', tabTypes: 'File Types', tabBrowser: 'Browser Extensions', tabVideo: 'Video & Instagram', tabFeedback: 'Feedback',
    secAppearance: 'Appearance & Color Theme', appearanceMode: 'Appearance Mode', modeSystem: 'System', modeLight: 'Light', modeDark: 'Dark', accentColor: 'Accent Color',
    secDownloads: 'Downloads & Folders', folderLabel: 'Download Folder', show: 'Show', choose: 'Choose…',
    organizeCat: 'Organize downloads into category subfolders (Archives, Images, Videos, Music, Documents…)',
    segmentsLabel: 'Parallel Segments (1–16)', maxConcurrentLabel: 'Concurrent Downloads (1–10)', speedLimitLabel: 'Speed Limit (KB/s, 0 = Unlimited)',
    watchClipboard: 'Automatically detect downloadable links in clipboard',
    showPopup: 'Show completion popup when finished', notifyDone: 'Send system notification when finished',
    secSystem: 'System, Startup & Magnet', openAtLogin: 'Open automatically at Windows login',
    minimizeToTray: 'Keep running in system tray when window is closed',
    setMagnetBtn: 'Set as Default for Magnet Links',
    secSiteLogin: 'Site Login (Optional — For Private Content)', ytLoginBtn: 'YouTube Login…', igLoginBtn: 'Instagram Login…', clearLoginBtn: 'Clear',
    secUpdates: 'Auto-Update (SHA-256 Verified)', checkUpdates: 'Check for Updates',
    secCapture: 'Browser Capture File Groups', customExtsLabel: 'Custom Extensions (comma-separated)',
    secBrowserOnly: 'Browser-Only Sites',
    secExt: 'Chrome, Edge, Brave, Opera & Firefox Extension',
    extHint: 'Click "Open Extension Folder", then open chrome://extensions, enable Developer Mode, and click "Load unpacked".',
    openExtFolder: 'Open Extension Folder',
    secEngines: 'Video, Audio & Social Media Engines',
    enginesHint: 'Engines for YouTube, Instagram and 10+ platforms auto-install on first download or can be installed/updated below.',
    secVideoDefaults: 'Default Video Settings', defaultContainer: 'Container Format', defaultQuality: 'Default Resolution', subtitleLangsLabel: 'Subtitle Languages',
    secFeedback: 'Feedback & Bug Report', fbType: 'Category', fbSubject: 'Subject', fbMessage: 'Description', fbSend: 'Submit Report (GitHub Issues)',
    close: 'Close', save: 'Save',
    states: { queued: 'Added', probing: 'Connecting', downloading: 'Downloading', paused: 'Paused', completed: 'Completed', failed: 'Error', cancelled: 'Cancelled' },
    ctxDetail: 'Open Download Window', ctxPause: 'Pause', ctxCancel: 'Cancel', ctxResume: 'Resume / Retry',
    ctxBrowser: 'Download in Browser', ctxCopy: 'Copy URL', ctxOpen: 'Open', ctxReveal: 'Show in Folder',
    ctxConvert: 'Quick Convert (FFmpeg)', ctxRemove: 'Remove from List', ctxDelete: 'Delete File & Remove',
    installBtn: 'Install / Update', installingBtn: 'Installing…', installed: 'Installed', missing: 'Not installed (auto-installs)',
    langSwitch: '🌐 Language: English (Switch to TR)'
  }
};

let currentState = null;
let currentFilter = 'all';
let sortKey = 'createdAt';
let sortDir = -1; // -1 desc, 1 asc
let selectedId = null;
let detailItemId = null;
let showDetailExtra = true;
let pendingClipboardUrl = '';
let selectedIgMode = 'auto';
let selectedYtAction = 'auto';
let draftAppearance = 'system';
let draftAccent = 'emerald';
let updateBannerDismissed = false;
let wizardBrowsers = [];
let wizardBrowserIdx = 0;
let wizardStep = 0;
let wizardCopiedPath = false;
let onboardingPrompted = false;

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtBytes(b) {
  const n = Number(b) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function fmtSpeed(bps) {
  return `${fmtBytes(bps)}/s`;
}

function fmtDuration(sec) {
  if (sec == null || !isFinite(sec) || sec < 0) return '';
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return `${m}m ${r}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function fmtRelative(ts, lang) {
  const diff = Math.max(0, Math.round((Date.now() - (ts || Date.now())) / 1000));
  if (diff < 60) return lang === 'en' ? 'Just now' : 'Az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} ${lang === 'en' ? 'min ago' : 'dk önce'}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ${lang === 'en' ? 'hr ago' : 'sa önce'}`;
  return `${Math.floor(diff / 86400)} ${lang === 'en' ? 'd ago' : 'gün önce'}`;
}

function applyTheme(mode, accent) {
  const resolved = mode === 'system' ? (prefersDark.matches ? 'dark' : 'light') : (mode || 'dark');
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.setAttribute('data-accent', accent || 'emerald');
}
prefersDark.addEventListener('change', () => {
  if (currentState?.settings?.appearanceMode === 'system') {
    applyTheme('system', currentState.settings.accentTheme);
  }
});

function applyLang(lang) {
  const dict = I18N[lang] || I18N.tr;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (dict[k]) el.textContent = dict[k];
  });
  document.getElementById('searchInput').placeholder = dict.searchPlaceholder;
  document.getElementById('settingsLangBtn').textContent = dict.langSwitch;
}

function buildSegmentBarHtml(item, large = false) {
  const stateCls = item.state === 'paused' ? 'paused' : (item.state === 'failed' ? 'failed' : '');
  const segs = Array.isArray(item.segments) ? item.segments : [];
  const total = Number(item.total) || 0;
  const pct = total > 0 ? Math.min(100, (item.received / total) * 100) : (item.state === 'completed' ? 100 : 0);

  let inner = '';
  if (segs.length > 1 && total > 0) {
    for (const s of segs) {
      if (s.received > 0) {
        const left = (s.start / total) * 100;
        const width = Math.max(0.5, (s.received / total) * 100);
        inner += `<div class="seg-fill ${stateCls}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></div>`;
      }
    }
    for (let i = 1; i < segs.length; i += 1) {
      const left = (segs[i].start / total) * 100;
      inner += `<div class="seg-div" style="left:${left.toFixed(2)}%"></div>`;
    }
  } else {
    inner = `<div class="seg-fill ${stateCls}" style="left:0;width:${pct.toFixed(1)}%"></div>`;
  }
  return `<div class="seg-bar ${large ? 'lg' : ''}">${inner}</div>`;
}

function statusTextFor(item, dict) {
  if (item.state === 'completed') return dict.states.completed;
  if (item.state === 'queued') return dict.states.queued;
  if (item.state === 'cancelled') return dict.states.cancelled;
  if (item.state === 'failed') return `${dict.states.failed}: ${item.error || ''}`;
  const pct = item.total > 0 ? `${Math.min(100, Math.round((item.received / item.total) * 100))}% ` : '';
  if (item.stage) return `${pct}${item.stage}`;
  return `${pct}${dict.states[item.state] || item.state}`;
}

function getFilteredSorted(items) {
  let list = items.slice();
  if (currentFilter === 'finished') list = list.filter((i) => i.state === 'completed');
  else if (currentFilter === 'unfinished') list = list.filter((i) => i.state !== 'completed');
  else if (currentFilter.startsWith('cat:')) {
    const c = currentFilter.slice(4);
    list = list.filter((i) => (i.category || 'other') === c);
  }

  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  if (q) {
    list = list.filter((i) => (i.name || '').toLowerCase().includes(q) || (i.url || '').toLowerCase().includes(q));
  }

  list.sort((a, b) => {
    const va = a[sortKey] ?? '';
    const vb = b[sortKey] ?? '';
    if (typeof va === 'string') return va.localeCompare(String(vb)) * sortDir;
    return ((Number(va) || 0) - (Number(vb) || 0)) * sortDir;
  });
  return list;
}

function render(state) {
  currentState = state;
  const s = state.settings || {};
  const lang = s.lang === 'en' ? 'en' : 'tr';
  const dict = I18N[lang];

  applyTheme(s.appearanceMode || 'system', s.accentTheme || 'emerald');
  applyLang(lang);

  document.getElementById('versionPill').textContent = `v${state.version}`;
  document.getElementById('statActive').textContent = state.activeCount;
  document.getElementById('statSpeed').textContent = state.totalSpeed > 0 ? fmtSpeed(state.totalSpeed) : '0 KB/s';
  document.getElementById('statDone').textContent = state.doneCount;

  const dotCls = state.bridgeRunning ? 'dot' : 'dot off';
  document.getElementById('bridgeDot').className = dotCls;
  document.getElementById('sbDot').className = dotCls;
  document.getElementById('bridgeSubLabel').textContent = state.bridgeRunning ? dict.bridgeSubOn : dict.bridgeSubOff;
  document.getElementById('sbBridgeText').textContent = state.bridgeRunning ? dict.sbBridgeOn : dict.sbBridgeOff;

  const items = state.items || [];
  const unfinished = items.filter((i) => i.state !== 'completed').length;
  document.getElementById('sbUnfinished').textContent = `${unfinished}`;
  document.getElementById('sbSpeed').textContent = fmtSpeed(state.totalSpeed || 0);

  // Sidebar badge counts
  document.getElementById('cnt-all').textContent = items.length;
  document.getElementById('cnt-finished').textContent = items.filter((i) => i.state === 'completed').length;
  document.getElementById('cnt-unfinished').textContent = unfinished;
  for (const c of ['image', 'music', 'video', 'apps', 'document', 'compressed', 'other']) {
    document.getElementById(`cnt-${c}`).textContent = items.filter((i) => (i.category || 'other') === c).length;
  }

  const filtered = getFilteredSorted(items);
  const tableWrap = document.getElementById('tableWrap');
  const emptyState = document.getElementById('emptyState');
  const q = document.getElementById('searchInput').value.trim();

  if (!filtered.length) {
    tableWrap.hidden = true;
    emptyState.hidden = false;
    document.getElementById('emptyTitle').textContent = q ? dict.noMatch : dict.emptyTitle;
    document.getElementById('emptySub').hidden = !!q;
    document.getElementById('featureBadges').hidden = !!q;
    document.getElementById('emptyAddBtn').hidden = !!q;
  } else {
    tableWrap.hidden = false;
    emptyState.hidden = true;
    const tbody = document.getElementById('downloadTbody');
    tbody.innerHTML = filtered.map((item) => {
      const cat = item.category || 'other';
      const unknown = item.sizeUnknown || (item.total === 1000 && ['video', 'torrent', 'instagram'].includes(item.kind));
      const sizeTxt = item.total > 0 && !unknown
        ? fmtBytes(item.total)
        : (item.received > 0 && !unknown ? fmtBytes(item.received) : '—');
      const showBar = ['downloading', 'paused', 'probing'].includes(item.state);
      const speedTxt = item.state === 'downloading' && item.speed > 0 ? fmtSpeed(item.speed) : '';
      const etaTxt = item.state === 'downloading' ? fmtDuration(item.eta) : '';

      return `
        <tr data-id="${esc(item.id)}" class="${selectedId === item.id ? 'selected' : ''}">
          <td>
            <div class="name-cell">
              <span class="cat-ico">${CAT_ICONS[cat] || '📁'}</span>
              <div class="name-meta">
                <div class="file-title" title="${esc(item.url)}">${esc(item.name)}</div>
                <div class="file-sub">${esc(dict['cat_' + cat] || cat)}</div>
              </div>
            </div>
          </td>
          <td class="mono">${esc(sizeTxt)}</td>
          <td>
            <div class="status-cell">
              <div class="status-txt ${item.state === 'failed' ? 'err' : ''}" title="${esc(item.error || '')}">${esc(statusTextFor(item, dict))}</div>
              ${showBar ? buildSegmentBarHtml(item) : ''}
            </div>
          </td>
          <td class="mono">${esc(speedTxt)}</td>
          <td class="mono">${esc(etaTxt)}</td>
          <td class="mono" style="color:var(--muted)">${esc(fmtRelative(item.createdAt, lang))}</td>
        </tr>
      `;
    }).join('');
  }

  if (detailItemId) renderDetailModal();
  if (document.getElementById('settingsModal').classList.contains('open')) {
    renderToolsList();
    renderBrowserCards();
    renderBrowserOnlySites();
    renderSiteLoginStatus();
  }
  if (document.getElementById('wizardModal').classList.contains('open')) {
    renderWizard();
  }
  renderSystemBanners(state, lang);

  if (!onboardingPrompted && s.onboardingDone === false) {
    onboardingPrompted = true;
    openBrowserWizard();
  }
}

function renderSystemBanners(state, lang) {
  const tr = lang !== 'en';
  const upd = state.update || {};
  const quickUpdate = document.getElementById('quickUpdate');
  const hasUpdate = ['available', 'downloading', 'ready', 'installing'].includes(upd.status) || Boolean(upd.hasUpdate);
  quickUpdate.hidden = !hasUpdate;
  quickUpdate.disabled = ['checking','downloading','installing'].includes(upd.status);
  quickUpdate.textContent = quickUpdate.disabled ? (upd.status === 'downloading' ? (upd.progress || 0) + '%' : '…') : tr ? '↻ Güncelle' : '↻ Update';
  const updEl = document.getElementById('updateBanner');
  const updBtn = document.getElementById('installUpdateNowBtn');
  // #10: Bant otomatik güncelleme açıkken de görünür (hazır güncelleme ne zaman kurulacak, kullanıcı bilir)
  if (!updateBannerDismissed && (upd.status === 'downloading' || upd.status === 'ready' || upd.status === 'installing')) {
    updEl.hidden = false;
    if (upd.status === 'downloading') {
      document.getElementById('updateBannerText').textContent = tr
        ? `Yeni sürüm v${upd.latestVersion} arka planda indiriliyor (${upd.progress || 0}%)…`
        : `Downloading update v${upd.latestVersion} in background (${upd.progress || 0}%)…`;
      updBtn.hidden = true;
    } else if (upd.status === 'installing') {
      document.getElementById('updateBannerText').textContent = tr
        ? `OER Download Manager v${upd.latestVersion} kuruluyor, uygulama kapanıp yeniden açılacak…`
        : `Installing OER Download Manager v${upd.latestVersion}, restarting shortly…`;
      updBtn.hidden = true;
    } else if (!upd.installerPath) {
      document.getElementById('updateBannerText').textContent = tr
        ? `OER Download Manager v${upd.latestVersion} indirilebilir.`
        : `OER Download Manager v${upd.latestVersion} is available.`;
      updBtn.disabled = false;
      updBtn.hidden = false;
    } else {
      const auto = state.settings?.autoUpdateApp !== false;
      document.getElementById('updateBannerText').textContent = tr
        ? `✓ OER Download Manager v${upd.latestVersion} arka planda indirildi ve SHA-256 doğrulandı.${auto ? ' İndirmeler bitince ve pencere kullanılmıyorken otomatik kurulacak.' : ''}`
        : `✓ OER Download Manager v${upd.latestVersion} downloaded & SHA-256 verified.${auto ? ' It installs automatically when downloads finish and the window is idle.' : ''}`;
      updBtn.disabled = false;
      updBtn.hidden = false;
    }
  } else {
    updEl.hidden = true;
  }

  const bs = state.bootstrap || {};
  const bsEl = document.getElementById('bootstrapBanner');
  if (bs.active) {
    bsEl.hidden = false;
    document.getElementById('bootstrapBannerText').textContent = tr
      ? `⚙ Motorlar otomatik kuruluyor (${bs.doneCount + 1}/${bs.totalCount}): ${bs.currentTool} (${bs.progress || 0}%)…`
      : `⚙ Auto-installing engines (${bs.doneCount + 1}/${bs.totalCount}): ${bs.currentTool} (${bs.progress || 0}%)…`;
    document.getElementById('bootstrapProgressFill').style.width = `${Math.max(5, bs.progress || 0)}%`;
  } else {
    bsEl.hidden = true;
  }
}

// ---------- Sidebar & Sorting ----------
document.querySelectorAll('.side-item').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    if (e.target.id === 'catCaret') {
      const grp = document.getElementById('categoryGroup');
      grp.classList.toggle('collapsed');
      e.target.textContent = grp.classList.contains('collapsed') ? '▸' : '▾';
      return;
    }
    currentFilter = btn.getAttribute('data-filter');
    document.querySelectorAll('.side-item').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (currentState) render(currentState);
  });
});

document.querySelectorAll('.dl-table thead th[data-sort]').forEach((th) => {
  th.addEventListener('click', () => {
    const key = th.getAttribute('data-sort');
    if (sortKey === key) sortDir *= -1;
    else { sortKey = key; sortDir = key === 'createdAt' ? -1 : 1; }
    document.querySelectorAll('.sort-ind').forEach((el) => { el.textContent = ''; });
    const ind = document.getElementById(`sort-${key}`);
    if (ind) ind.textContent = sortDir === 1 ? '▴' : '▾';
    if (currentState) render(currentState);
  });
});

// ---------- Table Row Selection, Double-Click Detail, Context Menu ----------
const tbody = document.getElementById('downloadTbody');
tbody.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr) return;
  selectedId = tr.getAttribute('data-id');
  tbody.querySelectorAll('tr').forEach((r) => r.classList.toggle('selected', r === tr));
});

tbody.addEventListener('dblclick', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr) return;
  openDetailModal(tr.getAttribute('data-id'));
});

const ctxMenu = document.getElementById('ctxMenu');
tbody.addEventListener('contextmenu', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr || !currentState) return;
  e.preventDefault();
  const id = tr.getAttribute('data-id');
  selectedId = id;
  const item = currentState.items.find((i) => i.id === id);
  if (!item) return;
  const dict = I18N[currentState.settings?.lang === 'en' ? 'en' : 'tr'];

  const rows = [];
  rows.push(`<button class="ctx-item" data-act="detail">${esc(dict.ctxDetail)}</button>`);
  rows.push('<div class="ctx-sep"></div>');
  if (['downloading', 'probing', 'queued'].includes(item.state)) {
    rows.push(`<button class="ctx-item" data-act="pause">${esc(dict.ctxPause)}</button>`);
    rows.push(`<button class="ctx-item" data-act="cancel">${esc(dict.ctxCancel)}</button>`);
  }
  if (['paused', 'failed', 'cancelled', 'queued'].includes(item.state)) {
    rows.push(`<button class="ctx-item" data-act="resume">${esc(dict.ctxResume)}</button>`);
  }
  if (item.state === 'failed' && item.kind === 'file') {
    rows.push(`<button class="ctx-item" data-act="openInBrowser">${esc(dict.ctxBrowser)}</button>`);
  }
  rows.push('<div class="ctx-sep"></div>');
  rows.push(`<button class="ctx-item" data-act="copy">${esc(dict.ctxCopy)}</button>`);
  if (item.state === 'completed') {
    rows.push(`<button class="ctx-item" data-act="open">${esc(dict.ctxOpen)}</button>`);
    rows.push(`<button class="ctx-item" data-act="reveal">${esc(dict.ctxReveal)}</button>`);
    if (item.filePath) {
      rows.push('<div class="ctx-sep"></div>');
      rows.push(`<div class="ctx-head">${esc(dict.ctxConvert)}</div>`);
      rows.push(`<button class="ctx-item" data-convert="mp3">MP3 (320 kbps)</button>`);
      rows.push(`<button class="ctx-item" data-convert="wav">WAV (Lossless)</button>`);
      rows.push(`<button class="ctx-item" data-convert="m4a">M4A (AAC)</button>`);
      rows.push(`<button class="ctx-item" data-convert="mp4_edit">Edit-Ready MP4 (H.264)</button>`);
    }
  }
  rows.push('<div class="ctx-sep"></div>');
  rows.push(`<button class="ctx-item" data-act="remove">${esc(dict.ctxRemove)}</button>`);
  if (item.state === 'completed') {
    rows.push(`<button class="ctx-item danger" data-act="deleteFile">${esc(dict.ctxDelete)}</button>`);
  }

  ctxMenu.innerHTML = rows.join('');
  ctxMenu.dataset.id = id;
  ctxMenu.hidden = false;
  const x = Math.min(window.innerWidth - 230, e.clientX);
  const y = Math.min(window.innerHeight - ctxMenu.offsetHeight - 10, e.clientY);
  ctxMenu.style.left = `${Math.max(8, x)}px`;
  ctxMenu.style.top = `${Math.max(8, y)}px`;
});

ctxMenu.addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = ctxMenu.dataset.id;
  ctxMenu.hidden = true;
  const item = currentState?.items?.find((i) => i.id === id);
  if (!item) return;

  const conv = btn.getAttribute('data-convert');
  if (conv && item.filePath) {
    const res = await window.oer.quickConvert(item.filePath, conv);
    if (!res.ok) alert(res.error || 'Convert error');
    return;
  }
  const act = btn.getAttribute('data-act');
  if (act === 'detail') openDetailModal(id);
  else if (act === 'copy') window.oer.copyText(item.url);
  else if (act) window.oer.downloadAction(id, act);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#ctxMenu')) ctxMenu.hidden = true;
});

// ---------- IDM-Style Download Detail Modal ----------
const detailModal = document.getElementById('detailModal');
function openDetailModal(id) {
  detailItemId = id;
  detailModal.classList.add('open');
  renderDetailModal();
}
function closeDetailModal() {
  detailItemId = null;
  detailModal.classList.remove('open');
}
document.getElementById('closeDetailX').addEventListener('click', closeDetailModal);
document.getElementById('toggleDetailsBtn').addEventListener('click', () => {
  showDetailExtra = !showDetailExtra;
  renderDetailModal();
});
document.getElementById('autoCloseDetailChk').addEventListener('change', (e) => {
  window.oer.updateSettings({ autoCloseDetail: e.target.checked });
});

function renderDetailModal() {
  const item = currentState?.items?.find((i) => i.id === detailItemId);
  if (!item) { closeDetailModal(); return; }
  const lang = currentState.settings?.lang === 'en' ? 'en' : 'tr';
  const dict = I18N[lang];
  const tr = lang === 'tr';

  document.getElementById('detailTitle').textContent = item.name;
  document.getElementById('autoCloseDetailChk').checked = !!currentState.settings?.autoCloseDetail;
  document.getElementById('toggleDetailsBtn').textContent = showDetailExtra ? dict.hideDetails : dict.showDetails;

  const pct = item.total > 0 ? Math.min(100, Math.round((item.received / item.total) * 100)) : 0;
  const resumeLabel = item.kind === 'torrent' ? 'aria2c' : item.kind === 'video' ? 'yt-dlp' : item.kind === 'instagram' ? 'gallery-dl' : (item.supportsRanges ? (tr ? 'Evet' : 'Yes') : (tr ? 'Hayır' : 'No'));

  document.getElementById('detailGrid').innerHTML = `
    <div class="info-k">URL</div><div class="info-v" title="${esc(item.url)}">${esc(item.url)}</div>
    <div class="info-k">${tr ? 'Durum' : 'Status'}</div><div class="info-v ${item.state === 'failed' ? 'err' : ''}">${esc(statusTextFor(item, dict))}</div>
    <div class="info-k">${tr ? 'Dosya boyutu' : 'File size'}</div><div class="info-v">${item.total > 0 && !item.sizeUnknown ? fmtBytes(item.total) : (tr ? 'Bilinmiyor' : 'Unknown')}</div>
    <div class="info-k">${tr ? 'İndirilen' : 'Downloaded'}</div><div class="info-v">${item.sizeUnknown ? `${pct}%` : `${fmtBytes(item.received)} (${pct}%)`}</div>
    <div class="info-k">${tr ? 'Aktarım hızı' : 'Transfer rate'}</div><div class="info-v">${item.state === 'downloading' ? fmtSpeed(item.speed) : '—'}</div>
    <div class="info-k">${tr ? 'Kalan süre' : 'Time left'}</div><div class="info-v">${item.state === 'downloading' ? (fmtDuration(item.eta) || '—') : '—'}</div>
    <div class="info-k">${tr ? 'Devam desteği' : 'Resume'}</div><div class="info-v">${esc(resumeLabel)}</div>
    <div class="info-k">${tr ? 'Kayıt yeri' : 'Save to'}</div><div class="info-v" title="${esc(item.filePath || item.targetDir)}">${esc(item.filePath || item.targetDir || '')}</div>
  `;

  document.getElementById('detailBarWrap').innerHTML = buildSegmentBarHtml(item, true);

  const btns = [];
  if (['downloading', 'probing'].includes(item.state)) {
    btns.push(`<button class="sm" data-dact="pause">${esc(dict.ctxPause)}</button>`);
    btns.push(`<button class="sm" data-dact="cancel">${esc(dict.ctxCancel)}</button>`);
  } else if (item.state === 'completed') {
    btns.push(`<button class="primary sm" data-dact="open">${esc(dict.ctxOpen)}</button>`);
    btns.push(`<button class="sm" data-dact="reveal">${esc(dict.ctxReveal)}</button>`);
  } else {
    if (item.state === 'failed' && item.kind === 'file') {
      btns.push(`<button class="sm" data-dact="openInBrowser">${esc(dict.ctxBrowser)}</button>`);
    }
    btns.push(`<button class="primary sm" data-dact="resume">${esc(dict.ctxResume)}</button>`);
  }
  document.getElementById('detailActionBtns').innerHTML = btns.join('');

  const extra = document.getElementById('detailExtra');
  extra.hidden = !showDetailExtra;
  if (showDetailExtra) {
    if (item.kind === 'file' && Array.isArray(item.segments) && item.segments.length) {
      extra.innerHTML = `
        <table class="seg-table">
          <thead><tr><th>#</th><th>${tr ? 'İndirilen' : 'Downloaded'}</th><th>${tr ? 'Durum' : 'Info'}</th></tr></thead>
          <tbody>
            ${item.segments.map((sg, idx) => {
              const len = Math.max(1, sg.end - sg.start + 1);
              const sp = Math.min(100, Math.round((sg.received / len) * 100));
              return `<tr><td>${idx + 1}</td><td>${fmtBytes(sg.received)} / ${fmtBytes(len)} (${sp}%)</td><td>${esc(sg.state || '')}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      `;
    } else {
      extra.innerHTML = `<pre class="log-box">${esc(item.log || (tr ? 'İşlem günlüğü bekleniyor…' : 'Waiting for log output…'))}</pre>`;
    }
  }
}

document.getElementById('detailActionBtns').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-dact]');
  if (!b || !detailItemId) return;
  window.oer.downloadAction(detailItemId, b.getAttribute('data-dact'));
});

// ---------- Add Download Modal ----------
const addModal = document.getElementById('addModal');
function openAddModal(prefill = '') {
  addModal.classList.add('open');
  const input = document.getElementById('urlInput');
  if (prefill) input.value = prefill;
  document.getElementById('urlError').hidden = true;
  detectAddUrlKind();
  input.focus();
}

function detectAddUrlKind() {
  const raw = document.getElementById('urlInput').value.trim();
  const first = raw.split(/\r?\n/)[0]?.trim().toLowerCase() || '';
  const isIg = /instagram\.com/.test(first);
  const isYt = /youtube\.com|youtu\.be/.test(first);
  const isPl = /list=|\/playlist/.test(first);
  const isMag = /^magnet:\?/.test(first) || /\.torrent$/i.test(first);

  const tag = document.getElementById('urlKindTag');
  if (isIg) { tag.textContent = '📷 Instagram'; tag.hidden = false; }
  else if (isYt) { tag.textContent = isPl ? '▶ YouTube Playlist' : '▶ YouTube Studio'; tag.hidden = false; }
  else if (isMag) { tag.textContent = '🧲 Magnet / Torrent'; tag.hidden = false; }
  else { tag.hidden = true; }

  document.getElementById('igBox').hidden = !isIg;
  document.getElementById('ytBox').hidden = isIg || isMag;
  if (isPl) document.getElementById('playlistChk').checked = true;
}

document.getElementById('urlInput').addEventListener('input', detectAddUrlKind);
document.getElementById('pickTorrentBtn').addEventListener('click', async () => {
  const file = await window.oer.pickTorrent();
  if (!file) return;
  const inp = document.getElementById('urlInput');
  inp.value = inp.value.trim() ? `${inp.value.trim()}\n${file}` : file;
  detectAddUrlKind();
});

document.getElementById('igModeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-val]');
  if (!b) return;
  selectedIgMode = b.getAttribute('data-val');
  document.querySelectorAll('#igModeSeg button').forEach((x) => x.classList.toggle('active', x === b));
});

document.getElementById('ytActionSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-val]');
  if (!b) return;
  selectedYtAction = b.getAttribute('data-val');
  document.querySelectorAll('#ytActionSeg button').forEach((x) => x.classList.toggle('active', x === b));
});

document.getElementById('newBtn').addEventListener('click', () => openAddModal());
document.getElementById('emptyAddBtn').addEventListener('click', () => openAddModal());
document.getElementById('cancelAddBtn').addEventListener('click', () => addModal.classList.remove('open'));

function parseTrimSeconds(raw) {
  const s = String(raw || '').trim().replace(/\./g, ':');
  if (!s) return null;
  const parts = s.split(':');
  if (parts.length > 3 || parts.some(p => !/^\d+$/.test(p) || Number(p) > 99999999)) return NaN;
  if (parts.length > 1 && (+parts.at(-1) >= 60 || (parts.length === 3 && +parts[1] >= 60))) return NaN;
  return parts.reduce((v,p) => v*60+Number(p),0);
}

document.getElementById('startAddBtn').addEventListener('click', async () => {
  const raw = document.getElementById('urlInput').value.trim();
  if (!raw) return;
  const urls = raw.split(/\r?\n/).map((u) => u.trim()).filter(Boolean);
  const quality = document.getElementById('qualitySelect').value;
  const trimStart = document.getElementById('trimStartInput').value.trim();
  const trimEnd = document.getElementById('trimEndInput').value.trim();
  if (trimStart || trimEnd) {
    const sSec = parseTrimSeconds(trimStart || '0');
    const eSec = !trimEnd || /^inf$/i.test(trimEnd) ? Infinity : parseTrimSeconds(trimEnd);
    if (isNaN(sSec) || isNaN(eSec) || sSec >= eSec) {
      const errEl = document.getElementById('urlError');
      const tr = (currentState?.settings?.lang || 'tr') !== 'en';
      errEl.textContent = tr ? 'Geçerli bir başlangıç ve daha geç bir bitiş girin.' : 'Enter valid times with end after start.';
      errEl.hidden = false;
      return;
    }
  }
  const subtitleLangs = document.getElementById('subLangInput').value.trim() || 'tr,en';
  const includeSubtitles = document.getElementById('includeSubChk').checked;
  const downloadPlaylist = document.getElementById('playlistChk').checked;

  let anyError = '';
  for (const url of urls) {
    const res = await window.oer.addDownload({
      url,
      options: {
        mode: selectedYtAction,
        instagramMode: selectedIgMode,
        quality,
        trimStart,
        trimEnd,
        subtitleLangs,
        includeSubtitles,
        downloadPlaylist
      }
    });
    if (!res.ok) anyError = res.error || 'Error';
  }

  if (anyError) {
    const errEl = document.getElementById('urlError');
    errEl.textContent = anyError;
    errEl.hidden = false;
    return;
  }

  document.getElementById('urlInput').value = '';
  document.getElementById('trimStartInput').value = '';
  document.getElementById('trimEndInput').value = '';
  addModal.classList.remove('open');
});

// ---------- Settings Modal (5 Tabs + 8 Accent Colors) ----------
const settingsModal = document.getElementById('settingsModal');

function renderAccentGrid() {
  const lang = currentState?.settings?.lang === 'en' ? 'en' : 'tr';
  document.getElementById('accentGrid').innerHTML = ACCENT_THEMES.map((t) => {
    const sel = draftAccent === t.id;
    return `
      <button type="button" class="accent-card ${sel ? 'selected' : ''}" data-accent-id="${t.id}">
        <span class="accent-dot" style="background:linear-gradient(135deg,${t.c1},${t.c2})">${sel ? '✓' : ''}</span>
        <span class="accent-name">${esc(lang === 'en' ? t.en : t.tr)}</span>
      </button>
    `;
  }).join('');
}

function renderToolsList() {
  const dict = I18N[currentState?.settings?.lang === 'en' ? 'en' : 'tr'];
  const tools = currentState?.tools || {};
  const specs = [
    { id: 'yt-dlp', label: 'yt-dlp (YouTube, X, TikTok, Vimeo…)', path: tools.ytdlp },
    { id: 'ffmpeg', label: 'FFmpeg (4K Birleştirme, MP3/WAV/M4A, Trim)', path: tools.ffmpeg },
    { id: 'deno', label: 'Deno (YouTube JS İmza Çözücü)', path: tools.deno },
    { id: 'gallery-dl', label: 'gallery-dl (Instagram Fotoğraf & Profil)', path: tools.galleryDl },
    { id: 'aria2c', label: 'aria2c (Torrent & Magnet)', path: tools.aria2c }
  ];
  document.getElementById('toolList').innerHTML = specs.map((t) => `
    <div class="tool-row">
      <div class="tool-info">
        <div class="tool-name">${esc(t.label)}</div>
        <div class="tool-path">${t.path ? `<span class="tool-ok">✓ ${esc(dict.installed)}:</span> ${esc(t.path)}` : esc(dict.missing)}</div>
      </div>
      <button type="button" class="sm" data-install-tool="${t.id}">${esc(dict.installBtn)}</button>
    </div>
  `).join('');
}

function renderBrowserCards() {
  const tr = (currentState?.settings?.lang || 'tr') !== 'en';
  const browsers = currentState?.browsers || [];
  const icons = { chrome: '🌐', edge: '🔷', brave: '🦁', opera: '🔴', firefox: '🦊' };
  const listEl = document.getElementById('browserCardsList');
  if (!listEl) return;
  listEl.innerHTML = browsers.map((b) => {
    const statusHtml = b.connected
      ? `<span class="tool-ok">✓ ${tr ? 'Bağlandı' : 'Connected'}${b.extensionVersion ? ` (v${esc(b.extensionVersion)})` : ''}</span>`
      : (b.installed ? (tr ? 'Kurulu — Eklenti bekleniyor' : 'Installed — Waiting for extension') : (tr ? 'Bilgisayarda yüklü değil' : 'Not installed'));
    return `
      <div class="tool-row">
        <div class="tool-info">
          <div class="tool-name">${icons[b.id] || '🌐'} ${esc(b.name)}</div>
          <div class="tool-path">${statusHtml}</div>
        </div>
        <button type="button" class="sm" data-wiz-browser="${b.id}">${tr ? 'Kurulum Sihirbazı' : 'Setup Wizard'}</button>
      </div>
    `;
  }).join('');
}

function renderBrowserOnlySites() {
  const listEl = document.getElementById('browserOnlyList');
  if (!listEl) return;
  const sites = currentState?.settings?.browserOnlySites || [];
  const tr = (currentState?.settings?.lang || 'tr') !== 'en';
  if (!sites.length) {
    listEl.innerHTML = `<span class="muted-text">${tr ? 'Site yok' : 'No sites'}</span>`;
    return;
  }
  listEl.innerHTML = sites.map((site) => `
    <span class="site-chip">
      <span>${esc(site)}</span>
      <button type="button" class="site-chip-del" data-remove-site="${esc(site)}" title="${tr ? 'Kaldır' : 'Remove'}">✕</button>
    </span>
  `).join('');
}

function renderSiteLoginStatus() {
  const el = document.getElementById('siteLoginStatus');
  const clr = document.getElementById('clearLoginBtn');
  if (!el) return;
  const tr = (currentState?.settings?.lang || 'tr') !== 'en';
  const login = currentState?.siteLogin || { count: 0, domains: [] };
  if (login.count > 0) {
    const doms = (login.domains || []).slice(0, 4).join(', ');
    el.innerHTML = `<span class="tool-ok">✓ ${tr ? 'Oturum açık' : 'Signed in'}:</span> ${esc(doms)} (${login.count} ${tr ? 'çerez' : 'cookies'})`;
    if (clr) clr.disabled = false;
  } else {
    el.textContent = tr
      ? 'Uygulama içi oturum kapalı (tarayıcı çerezleri aktif)'
      : 'Not signed in (browser cookies active)';
    if (clr) clr.disabled = true;
  }
}

function openSettingsModal() {
  const s = currentState?.settings || {};
  draftAppearance = s.appearanceMode || 'system';
  draftAccent = s.accentTheme || 'emerald';

  document.querySelectorAll('#appearanceSeg button').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-val') === draftAppearance);
  });
  renderAccentGrid();
  renderToolsList();
  renderBrowserCards();
  renderBrowserOnlySites();
  renderSiteLoginStatus();

  document.getElementById('folderInput').value = s.downloadDir || '';
  document.getElementById('organizeCatChk').checked = s.organizeByCategory !== false;
  document.getElementById('segmentsInput').value = s.segmentCount || 12;
  document.getElementById('maxConcurrentInput').value = s.maxConcurrent || 4;
  document.getElementById('speedLimitInput').value = s.speedLimitKBps || 0;
  document.getElementById('watchClipChk').checked = s.watchClipboard !== false;
  document.getElementById('showPopupChk').checked = s.showCompletePopup !== false;
  document.getElementById('notifyChk').checked = s.notifyOnComplete !== false;
  document.getElementById('openAtLoginChk').checked = s.openAtLogin !== false;
  document.getElementById('minimizeToTrayChk').checked = s.minimizeToTray !== false;
  document.getElementById('magnetStatusText').textContent = '';
  document.getElementById('autoUpdateAppChk').checked = s.autoUpdateApp !== false;
  document.getElementById('autoUpdateYtDlpChk').checked = s.autoUpdateYtDlp !== false;
  document.getElementById('repoInput').value = s.githubUpdateRepo || 'oerium/OER-Downlaod-Menager';

  const groups = new Set(s.captureGroupIDs || []);
  document.querySelectorAll('.cap-group').forEach((chk) => { chk.checked = groups.has(chk.value); });
  document.getElementById('customExtsInput').value = s.customExtensions || '';
  document.getElementById('videoContainerSelect').value = s.videoContainer || 'mp4';
  document.getElementById('videoMaxHeightSelect').value = String(s.videoMaxHeight ?? 1080);
  const subIn = document.getElementById('subtitleLangsInput');
  if (subIn) subIn.value = s.subtitleLanguages || 'tr,en';

  settingsModal.classList.add('open');
}

document.getElementById('tbSettingsBtn').addEventListener('click', openSettingsModal);
document.getElementById('closeSettingsBtn').addEventListener('click', () => {
  settingsModal.classList.remove('open');
  if (currentState?.settings) applyTheme(currentState.settings.appearanceMode, currentState.settings.accentTheme);
});

document.getElementById('settingsTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.tab-btn');
  if (!btn) return;
  const tab = btn.getAttribute('data-tab');
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
});

document.getElementById('appearanceSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-val]');
  if (!btn) return;
  draftAppearance = btn.getAttribute('data-val');
  document.querySelectorAll('#appearanceSeg button').forEach((b) => b.classList.toggle('active', b === btn));
  applyTheme(draftAppearance, draftAccent);
});

document.getElementById('accentGrid').addEventListener('click', (e) => {
  const card = e.target.closest('.accent-card');
  if (!card) return;
  draftAccent = card.getAttribute('data-accent-id');
  renderAccentGrid();
  applyTheme(draftAppearance, draftAccent);
});

document.getElementById('settingsLangBtn').addEventListener('click', () => {
  const next = (currentState?.settings?.lang || 'tr') === 'tr' ? 'en' : 'tr';
  window.oer.updateSettings({ lang: next });
});

document.getElementById('pickFolderBtn').addEventListener('click', async () => {
  const picked = await window.oer.pickFolder();
  if (picked) document.getElementById('folderInput').value = picked;
});
document.getElementById('openFolderBtn').addEventListener('click', () => {
  window.oer.openFolder(document.getElementById('folderInput').value);
});
document.getElementById('openWizardFromSettingsBtn').addEventListener('click', () => {
  settingsModal.classList.remove('open');
  openBrowserWizard();
});
document.getElementById('browserCardsList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-wiz-browser]');
  if (!btn) return;
  settingsModal.classList.remove('open');
  openBrowserWizard(btn.getAttribute('data-wiz-browser'));
});
document.getElementById('tbWizardBtn').addEventListener('click', () => openBrowserWizard());
document.getElementById('installUpdateNowBtn').addEventListener('click', (e) => {
  e.currentTarget.disabled = true;
  window.oer.installReadyUpdate();
});
document.getElementById('dismissUpdateBtn').addEventListener('click', () => {
  updateBannerDismissed = true;
  document.getElementById('updateBanner').hidden = true;
});
document.getElementById('quickUpdate').addEventListener('click', () => {
  const upd = currentState?.update || {};
  if (upd.status === 'ready') {
    window.oer.installReadyUpdate();
  } else {
    document.getElementById('checkUpdatesSettingsBtn').click();
  }
});
document.getElementById('checkUpdatesSettingsBtn').addEventListener('click', () => {
  updateBannerDismissed = false;
  window.oer.checkUpdates();
});

// ---------- macOS-Style Guided Browser Extension Setup Wizard ----------
const wizardModal = document.getElementById('wizardModal');

async function openBrowserWizard(singleBrowserId = null) {
  const all = currentState?.browsers || [];
  if (singleBrowserId) {
    wizardBrowsers = all.filter((b) => b.id === singleBrowserId);
  } else {
    const installed = all.filter((b) => b.installed);
    wizardBrowsers = installed.length ? installed : all.slice(0, 2);
  }
  if (!wizardBrowsers.length) return;
  wizardBrowserIdx = 0;
  wizardStep = 0;
  wizardCopiedPath = false;
  wizardModal.classList.add('open');
  await window.oer.prepareBrowserExt(wizardBrowsers[0].id);
  renderWizard();
}

// #19: Sihirbaz ✕ düğmesi ve Esc ile kapatılabilir
document.getElementById('wizCloseBtn')?.addEventListener('click', () => closeBrowserWizard());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && wizardModal.classList.contains('open')) closeBrowserWizard();
});

function closeBrowserWizard() {
  wizardModal.classList.remove('open');
  if (currentState?.settings?.onboardingDone === false) {
    window.oer.updateSettings({ onboardingDone: true });
  }
}

function renderWizard() {
  const base = wizardBrowsers[wizardBrowserIdx];
  if (!base) { closeBrowserWizard(); return; }
  const b = (currentState?.browsers || []).find((x) => x.id === base.id) || base;
  const lang = currentState?.settings?.lang === 'en' ? 'en' : 'tr';
  const dict = I18N[lang];
  const tr = lang === 'tr';
  const icons = { chrome: '🌐', edge: '🔷', brave: '🦁', opera: '🔴', firefox: '🦊' };
  const stepCount = 4;

  document.getElementById('wizBrowserIco').textContent = icons[b.id] || '🌐';
  document.getElementById('wizBrowserName').textContent = b.name;
  document.getElementById('wizStepSub').textContent = tr
    ? `Tarayıcı ${wizardBrowserIdx + 1} / ${wizardBrowsers.length} · Adım ${wizardStep + 1} / ${stepCount}`
    : `Browser ${wizardBrowserIdx + 1} of ${wizardBrowsers.length} · Step ${wizardStep + 1} of ${stepCount}`;

  document.getElementById('wizDots').innerHTML = Array.from({ length: stepCount }, (_, i) =>
    `<span class="wiz-dot ${i <= wizardStep ? 'active' : ''}"></span>`
  ).join('');

  document.getElementById('wizBackBtn').disabled = wizardStep === 0 && wizardBrowserIdx === 0;
  const isLastStep = wizardStep >= stepCount - 1;
  const isLastBrowser = wizardBrowserIdx >= wizardBrowsers.length - 1;
  document.getElementById('wizSkipBtn').hidden = isLastStep && isLastBrowser;
  document.getElementById('wizNextBtn').textContent = isLastStep
    ? (isLastBrowser ? dict.wizFinish : dict.wizNextBrowser)
    : dict.wizNext;

  const body = document.getElementById('wizBody');
  if (wizardStep === 0) {
    body.innerHTML = `
      <h3 class="wiz-step-title">${tr ? '1. Eklenti dosyaları hazırlandı' : '1. Extension files are prepared'}</h3>
      <p class="wiz-step-text">${tr
        ? `${esc(b.name)} tarayıcısı eklentilerin klasörden yüklenmesini ister. Dosyalarınız otomatik olarak şu konuma yerleştirildi:`
        : `${esc(b.name)} loads extensions from a folder. Your files were automatically prepared at:`}</p>
      <div class="path-box">${esc(b.pluginDir)}</div>
      <div class="btn-group">
        <button class="primary sm" id="wizPrepareBtn">${tr ? 'Dosyaları Yenile' : 'Prepare Files'}</button>
        <button class="sm" id="wizRevealBtn">${tr ? 'Klasörde Göster' : 'Show in Folder'}</button>
      </div>
      <div class="wiz-status ${b.prepared ? 'ok' : ''}">
        ${b.prepared
          ? `✓ ${tr ? `Dosyalar hazır (sürüm ${esc(b.bundledVersion)})` : `Files ready (version ${esc(b.bundledVersion)})`}`
          : (tr ? 'Dosyaları hazırlamak için yukarıdaki butona tıklayın' : 'Click Prepare Files above')}
      </div>
    `;
  } else if (wizardStep === 1) {
    body.innerHTML = `
      <h3 class="wiz-step-title">${tr ? '2. Eklentiler sayfasını aç ve Geliştirici Modunu etkinleştir' : '2. Open extensions page and turn on Developer mode'}</h3>
      <p class="wiz-step-text">${tr
        ? `Aşağıdaki butona tıklayarak ${esc(b.name)} eklentiler sayfasını doğrudan açın. Açılan sayfanın sağ üst köşesindeki "Geliştirici modu" (Developer mode) anahtarını açın.`
        : `Click below to open ${esc(b.name)}'s extensions page directly. Turn on "Developer mode" in the top-right corner.`}</p>
      <div class="btn-group">
        <button class="primary" id="wizOpenPageBtn">🌐 ${esc(b.extensionsUrl)} ${tr ? 'Sayfasını Aç' : 'Open Page'}</button>
      </div>
      <p class="wiz-step-text">${tr
        ? 'Not: Tarayıcı otomatik açılmazsa adres çubuğuna yapıştırmanız için adres panoya otomatik kopyalanır.'
        : 'Tip: If the browser does not open automatically, the URL is copied to your clipboard.'}</p>
    `;
  } else if (wizardStep === 2) {
    body.innerHTML = `
      <h3 class="wiz-step-title">${tr ? '3. Eklenti klasörünü tek tıkla yükle' : '3. Load the extension folder'}</h3>
      <p class="wiz-step-text">${tr
        ? 'Açılan eklentiler sayfasında "Paketlenmemiş öğe yükle" (Load unpacked) butonuna tıklayın. Aşağıdaki "Klasör Yolunu Kopyala" butonuna basıp dosya penceresinde Ctrl+V → Enter → "Klasör Seç" deyin.'
        : 'Click "Load unpacked" on the extensions page. Click "Copy Folder Path" below, then press Ctrl+V → Enter → "Select Folder" in the dialog.'}</p>
      <div class="path-box">${esc(b.pluginDir)}</div>
      <div class="btn-group">
        <button class="primary sm" id="wizCopyPathBtn">${wizardCopiedPath ? (tr ? '✓ Kopyalandı!' : '✓ Copied!') : (tr ? '📋 Klasör Yolunu Kopyala' : '📋 Copy Folder Path')}</button>
        <button class="sm" id="wizRevealBtn">${tr ? 'Klasörde Göster' : 'Show in Folder'}</button>
      </div>
    `;
  } else {
    body.innerHTML = `
      <h3 class="wiz-step-title">${tr ? `4. ${esc(b.name)} hazır!` : `4. ${esc(b.name)} is ready!`}</h3>
      <p class="wiz-step-text">${tr
        ? 'OER Download Manager eklentisini araç çubuğuna sabitleyin (yapboz simgesi → sabitle). Eklenti simgesine bir kez tıkladığınızda bağlantı aşağıda otomatik yeşil olacaktır.'
        : 'Pin OER Download Manager to the toolbar (puzzle icon → pin). Click the extension icon once and the status below will turn green automatically.'}</p>
      <div class="wiz-status ${b.connected ? 'ok' : ''}">
        ${b.connected
          ? `✓ ${tr ? 'Eklenti uygulamaya başarıyla bağlandı!' : 'Extension connected to the app!'}`
          : `⏳ ${tr ? 'Eklenti bağlantısı bekleniyor (tarayıcıdaki eklenti simgesine bir kez tıklayın)…' : 'Waiting for extension connection (click the extension popup once)…'}`}
      </div>
    `;
  }
}

document.getElementById('wizBody').addEventListener('click', async (e) => {
  const b = wizardBrowsers[wizardBrowserIdx];
  if (!b) return;
  if (e.target.id === 'wizPrepareBtn') {
    await window.oer.prepareBrowserExt(b.id);
    renderWizard();
  } else if (e.target.id === 'wizRevealBtn') {
    await window.oer.openExtensionFolder(b.id);
  } else if (e.target.id === 'wizOpenPageBtn') {
    await window.oer.openBrowserExtPage(b.id);
  } else if (e.target.id === 'wizCopyPathBtn') {
    const latest = (currentState?.browsers || []).find((x) => x.id === b.id) || b;
    await window.oer.copyText(latest.pluginDir);
    wizardCopiedPath = true;
    renderWizard();
  }
});

document.getElementById('wizBackBtn').addEventListener('click', () => {
  wizardCopiedPath = false;
  if (wizardStep > 0) wizardStep -= 1;
  else if (wizardBrowserIdx > 0) { wizardBrowserIdx -= 1; wizardStep = 0; }
  renderWizard();
});

document.getElementById('wizSkipBtn').addEventListener('click', async () => {
  wizardCopiedPath = false;
  if (wizardBrowserIdx >= wizardBrowsers.length - 1) closeBrowserWizard();
  else {
    wizardBrowserIdx += 1;
    wizardStep = 0;
    await window.oer.prepareBrowserExt(wizardBrowsers[wizardBrowserIdx].id);
    renderWizard();
  }
});

document.getElementById('wizNextBtn').addEventListener('click', async () => {
  wizardCopiedPath = false;
  if (wizardStep < 3) {
    wizardStep += 1;
    renderWizard();
  } else if (wizardBrowserIdx < wizardBrowsers.length - 1) {
    wizardBrowserIdx += 1;
    wizardStep = 0;
    await window.oer.prepareBrowserExt(wizardBrowsers[wizardBrowserIdx].id);
    renderWizard();
  } else {
    closeBrowserWizard();
  }
});

document.getElementById('toolList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-install-tool]');
  if (!btn) return;
  const tool = btn.getAttribute('data-install-tool');
  const dict = I18N[currentState?.settings?.lang === 'en' ? 'en' : 'tr'];
  btn.disabled = true;
  btn.textContent = dict.installingBtn;
  const res = await window.oer.installTool(tool);
  btn.disabled = false;
  btn.textContent = dict.installBtn;
  if (!res.ok) alert(res.error || 'Install error');
});

document.getElementById('sendFeedbackBtn').addEventListener('click', () => {
  window.oer.submitFeedback({
    type: document.getElementById('fbType').value,
    subject: document.getElementById('fbSubject').value.trim(),
    message: document.getElementById('fbMessage').value.trim()
  });
});

document.getElementById('browserOnlyList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-remove-site]');
  if (!btn) return;
  window.oer.removeBrowserOnlySite(btn.getAttribute('data-remove-site'));
});
document.getElementById('setMagnetBtn').addEventListener('click', async () => {
  const res = await window.oer.setMagnetHandler();
  const tr = (currentState?.settings?.lang || 'tr') !== 'en';
  document.getElementById('magnetStatusText').textContent = res?.ok
    ? (tr ? '✓ Magnet bağlantıları artık OER Download Manager ile açılıyor.' : '✓ OER Download Manager is now the default for magnet links.')
    : (res?.error || (tr ? 'Ayarlanamadı' : 'Could not set default'));
});
document.getElementById('ytLoginBtn').addEventListener('click', () => window.oer.openSiteLogin('youtube'));
document.getElementById('igLoginBtn').addEventListener('click', () => window.oer.openSiteLogin('instagram'));
document.getElementById('clearLoginBtn').addEventListener('click', () => window.oer.clearSiteCookies());

document.getElementById('saveSettingsBtn').addEventListener('click', async () => {
  const captureGroupIDs = Array.from(document.querySelectorAll('.cap-group:checked')).map((c) => c.value);
  await window.oer.updateSettings({
    appearanceMode: draftAppearance,
    accentTheme: draftAccent,
    downloadDir: document.getElementById('folderInput').value.trim(),
    organizeByCategory: document.getElementById('organizeCatChk').checked,
    segmentCount: Math.max(1, Math.min(16, parseInt(document.getElementById('segmentsInput').value, 10) || 12)),
    maxConcurrent: Math.max(1, Math.min(10, parseInt(document.getElementById('maxConcurrentInput').value, 10) || 4)),
    speedLimitKBps: Math.max(0, parseInt(document.getElementById('speedLimitInput').value, 10) || 0),
    watchClipboard: document.getElementById('watchClipChk').checked,
    showCompletePopup: document.getElementById('showPopupChk').checked,
    notifyOnComplete: document.getElementById('notifyChk').checked,
    openAtLogin: document.getElementById('openAtLoginChk').checked,
    minimizeToTray: document.getElementById('minimizeToTrayChk').checked,
    autoUpdateApp: document.getElementById('autoUpdateAppChk').checked,
    autoUpdateYtDlp: document.getElementById('autoUpdateYtDlpChk').checked,
    githubUpdateRepo: document.getElementById('repoInput').value.trim() || 'oerium/OER-Downlaod-Menager',
    captureGroupIDs,
    customExtensions: document.getElementById('customExtsInput').value.trim(),
    videoContainer: document.getElementById('videoContainerSelect').value,
    videoMaxHeight: parseInt(document.getElementById('videoMaxHeightSelect').value, 10) || 0,
    subtitleLanguages: (document.getElementById('subtitleLangsInput')?.value || 'tr,en').replace(/[^a-zA-Z,\-]/g, '') || 'tr,en'
  });
  settingsModal.classList.remove('open');
});

// ---------- Toolbar, Search, Clipboard, Drag&Drop, Shortcuts ----------
document.getElementById('tbResumeAllBtn').addEventListener('click', () => window.oer.resumeAll());
document.getElementById('tbPauseAllBtn').addEventListener('click', () => window.oer.pauseAll());
document.getElementById('tbClearBtn').addEventListener('click', () => window.oer.clearCompleted());
document.getElementById('searchInput').addEventListener('input', () => { if (currentState) render(currentState); });

const clipboardBar = document.getElementById('clipboardBar');
document.getElementById('cbDownloadBtn').addEventListener('click', () => {
  if (pendingClipboardUrl) openAddModal(pendingClipboardUrl);
  clipboardBar.hidden = true;
});
document.getElementById('cbDismissBtn').addEventListener('click', () => { clipboardBar.hidden = true; });

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
    e.preventDefault();
    openAddModal();
  } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
    e.preventDefault();
    openSettingsModal();
  } else if (e.key === 'Delete' && selectedId && !document.querySelector('.modal-backdrop.open') && document.activeElement.tagName !== 'INPUT') {
    window.oer.downloadAction(selectedId, 'remove');
    selectedId = null;
  } else if (e.key === 'Escape') {
    addModal.classList.remove('open');
    settingsModal.classList.remove('open');
    closeDetailModal();
  }
});

window.addEventListener('paste', (e) => {
  if (document.querySelector('.modal-backdrop.open') || ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  const txt = e.clipboardData?.getData('text')?.trim();
  if (txt && /^(https?:\/\/|www\.|magnet:\?)/i.test(txt)) {
    openAddModal(txt);
  }
});

document.addEventListener('dragover', (e) => { e.preventDefault(); });
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const txt = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain');
  if (txt && txt.trim()) openAddModal(txt.trim());
});

// ---------- IPC Subscriptions ----------
window.oer.onState(render);
window.oer.onOpenAddModal(() => openAddModal());
window.oer.onOpenDetailModal((id) => openDetailModal(id));
window.oer.onClipboardUrl((url) => {
  pendingClipboardUrl = url;
  const tr = (currentState?.settings?.lang || 'tr') !== 'en';
  document.getElementById('clipboardText').textContent = `${tr ? 'Panoda bağlantı algılandı:' : 'Link detected in clipboard:'} ${url}`;
  clipboardBar.hidden = false;
});
window.oer.onDownloadCompleted((item) => {
  if (detailItemId === item.id && currentState?.settings?.autoCloseDetail) {
    closeDetailModal();
  }
});
window.oer.getState().then(render);
