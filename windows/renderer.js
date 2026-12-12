'use strict';

const I18N = {
  tr: {
    active: 'Aktif',
    speed: 'Hız',
    done: 'Biten',
    settings: 'Ayarlar',
    newDownload: '+ Yeni İndirme',
    pauseAll: 'Tümünü Duraklat',
    resumeAll: 'Tümünü Devam Ettir',
    clearDone: 'Bitenleri Temizle',
    extBtn: 'Tarayıcı Eklentisi',
    checkUpdates: 'Güncelleme Kontrol Et',
    searchPlaceholder: 'Listede ara...',
    bridgeOn: 'Tarayıcı Köprüsü Aktif (127.0.0.1:48219)',
    bridgeOff: 'Tarayıcı Köprüsü Kapalı',
    emptyTitle: 'Henüz indirme yok',
    emptyBody: 'Yukarıdan "+ Yeni İndirme" ile bağlantı ekleyin veya Chrome/Edge/Opera eklentisini yükleyip tek tıkla indirin.',
    addTitle: 'Yeni İndirme Ekle',
    urlLabel: 'Bağlantı (URL) — Direkt dosya, YouTube, Instagram, X, TikTok, Vimeo, Facebook, LinkedIn, Behance, Pinterest, Reddit, Twitch',
    modeLabel: 'İndirme Türü',
    modeAuto: 'Otomatik Algıla',
    modeFile: 'Çok Parçalı Dosya (Turbo)',
    modeVideo: 'Video / Sosyal Medya (MP4)',
    modeMp3: 'Hızlı Dönüştür: MP3 (Ses)',
    modeWav: 'Hızlı Dönüştür: WAV (Kurgu Sesi)',
    modeM4a: 'Hızlı Dönüştür: M4A (AAC)',
    modeSub: 'Altyazı (.SRT)',
    qualityLabel: 'Kalite',
    trimStartLabel: 'Başlangıç (İsteğe Bağlı, örn. 01:15)',
    trimEndLabel: 'Bitiş (İsteğe Bağlı, örn. 02:45)',
    cancel: 'İptal',
    start: 'İndirmeyi Başlat',
    settingsTitle: 'Ayarlar',
    folderLabel: 'İndirme Klasörü',
    choose: 'Seç...',
    segmentsLabel: 'Parça Sayısı (Turbo)',
    speedLimitLabel: 'Hız Limiti (KB/s, 0 = Sınırsız)',
    repoLabel: 'GitHub Güncelleme Deposu',
    toolsLabel: 'Video Motoru (yt-dlp.exe)',
    installYtDlp: 'yt-dlp İndir / Güncelle',
    installingYtDlp: 'İndiriliyor...',
    ytdlpReady: 'Kurulu: ',
    ytdlpMissing: 'Kurulu değil — video/sosyal medya indirmek için tek tıkla kurun.',
    extHint: 'Tarayıcı eklentisini Chrome, Edge, Opera veya Brave\'de yüklemek için "Tarayıcı Eklentisi" butonuna tıklayın, açılan klasörü chrome://extensions sayfasında Geliştirici Modu açıkken "Paketlenmemiş öğe yükle" ile seçin.',
    close: 'Kapat',
    save: 'Kaydet',
    states: { downloading: 'İndiriliyor', probing: 'Hazırlanıyor', paused: 'Duraklatıldı', completed: 'Tamamlandı', failed: 'Hata', cancelled: 'İptal' },
    btnPause: 'Duraklat',
    btnResume: 'Devam',
    btnOpen: 'Aç',
    btnFolder: 'Klasör',
    btnRemove: 'Sil'
  },
  en: {
    active: 'Active',
    speed: 'Speed',
    done: 'Done',
    settings: 'Settings',
    newDownload: '+ New Download',
    pauseAll: 'Pause All',
    resumeAll: 'Resume All',
    clearDone: 'Clear Done',
    extBtn: 'Browser Extension',
    checkUpdates: 'Check Updates',
    searchPlaceholder: 'Search downloads...',
    bridgeOn: 'Browser Bridge Active (127.0.0.1:48219)',
    bridgeOff: 'Browser Bridge Offline',
    emptyTitle: 'No downloads yet',
    emptyBody: 'Click "+ New Download" above to paste a link, or load the Chrome/Edge/Opera extension for 1-click downloads.',
    addTitle: 'Add New Download',
    urlLabel: 'URL — Direct file, YouTube, Instagram, X, TikTok, Vimeo, Facebook, LinkedIn, Behance, Pinterest, Reddit, Twitch',
    modeLabel: 'Download Type',
    modeAuto: 'Auto Detect',
    modeFile: 'Multi-Segment File (Turbo)',
    modeVideo: 'Video / Social Media (MP4)',
    modeMp3: 'Quick Convert: MP3 (Audio)',
    modeWav: 'Quick Convert: WAV (Edit Audio)',
    modeM4a: 'Quick Convert: M4A (AAC)',
    modeSub: 'Subtitles (.SRT)',
    qualityLabel: 'Quality',
    trimStartLabel: 'Start Time (Optional, e.g. 01:15)',
    trimEndLabel: 'End Time (Optional, e.g. 02:45)',
    cancel: 'Cancel',
    start: 'Start Download',
    settingsTitle: 'Settings',
    folderLabel: 'Download Folder',
    choose: 'Browse...',
    segmentsLabel: 'Parallel Segments (Turbo)',
    speedLimitLabel: 'Speed Limit (KB/s, 0 = Unlimited)',
    repoLabel: 'GitHub Update Repo',
    toolsLabel: 'Video Engine (yt-dlp.exe)',
    installYtDlp: 'Install / Update yt-dlp',
    installingYtDlp: 'Downloading...',
    ytdlpReady: 'Installed: ',
    ytdlpMissing: 'Not installed — click to install yt-dlp.exe for video & social downloads.',
    extHint: 'Click "Browser Extension" to open the extension folder, then load it in chrome://extensions with Developer Mode enabled.',
    close: 'Close',
    save: 'Save',
    states: { downloading: 'Downloading', probing: 'Probing', paused: 'Paused', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled' },
    btnPause: 'Pause',
    btnResume: 'Resume',
    btnOpen: 'Open',
    btnFolder: 'Folder',
    btnRemove: 'Remove'
  }
};

let currentState = null;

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

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function applyLang(lang) {
  const dict = I18N[lang] || I18N.tr;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  document.getElementById('searchInput').placeholder = dict.searchPlaceholder;
  document.getElementById('langBtn').textContent = lang === 'tr' ? 'TR → EN' : 'EN → TR';
}

function render(state) {
  currentState = state;
  const lang = state.settings?.lang || 'tr';
  const dict = I18N[lang] || I18N.tr;
  applyLang(lang);

  document.getElementById('versionPill').textContent = `v${state.version}`;
  document.getElementById('statActive').textContent = state.activeCount;
  document.getElementById('statSpeed').textContent = fmtSpeed(state.totalSpeed);
  document.getElementById('statDone').textContent = state.doneCount;

  const dot = document.getElementById('bridgeDot');
  dot.className = state.bridgeRunning ? 'dot' : 'dot off';
  document.getElementById('bridgeLabel').textContent = state.bridgeRunning ? dict.bridgeOn : dict.bridgeOff;

  const ytdlpEl = document.getElementById('ytdlpStatus');
  if (ytdlpEl) {
    ytdlpEl.textContent = state.ytdlpPath ? `${dict.ytdlpReady}${state.ytdlpPath}` : dict.ytdlpMissing;
  }

  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const items = (state.items || []).filter((i) => !q || (i.name || '').toLowerCase().includes(q) || (i.url || '').toLowerCase().includes(q));
  const listEl = document.getElementById('downloadList');

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state"><h3>${esc(dict.emptyTitle)}</h3><p>${esc(dict.emptyBody)}</p></div>`;
    return;
  }

  listEl.innerHTML = items.map((item) => {
    const pct = item.total > 0 ? Math.min(100, Math.round((item.received / item.total) * 100)) : (item.state === 'completed' ? 100 : 0);
    const metaLeft = item.kind === 'video' && item.total === 1000
      ? `${pct}% · ${item.state === 'downloading' ? fmtSpeed(item.speed) : (dict.states[item.state] || item.state)}`
      : `${fmtBytes(item.received)}${item.total > 0 ? ' / ' + fmtBytes(item.total) : ''} (${pct}%)${item.state === 'downloading' ? ' · ' + fmtSpeed(item.speed) : ''}`;

    const actionBtns = [];
    if (item.state === 'downloading' || item.state === 'probing') {
      actionBtns.push(`<button data-act="pause" data-id="${esc(item.id)}">${esc(dict.btnPause)}</button>`);
    } else if (item.state === 'paused' || item.state === 'failed') {
      actionBtns.push(`<button data-act="resume" data-id="${esc(item.id)}">${esc(dict.btnResume)}</button>`);
    }
    if (item.state === 'completed') {
      actionBtns.push(`<button data-act="open" data-id="${esc(item.id)}">${esc(dict.btnOpen)}</button>`);
    }
    actionBtns.push(`<button data-act="reveal" data-id="${esc(item.id)}">${esc(dict.btnFolder)}</button>`);
    actionBtns.push(`<button data-act="remove" data-id="${esc(item.id)}">${esc(dict.btnRemove)}</button>`);

    return `
      <div class="dl-card">
        <div class="dl-top">
          <div class="dl-name" title="${esc(item.url)}">${esc(item.name)}</div>
          <span class="dl-badge ${esc(item.state)}">${esc(dict.states[item.state] || item.state)}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="dl-meta">
          <span>${esc(metaLeft)}</span>
          <div class="dl-btns">${actionBtns.join('')}</div>
        </div>
        ${item.error ? `<div class="dl-error">${esc(item.error)}</div>` : ''}
      </div>
    `;
  }).join('');
}

document.getElementById('downloadList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  window.oer.downloadAction(btn.getAttribute('data-id'), btn.getAttribute('data-act'));
});

document.getElementById('searchInput').addEventListener('input', () => {
  if (currentState) render(currentState);
});

document.getElementById('langBtn').addEventListener('click', () => {
  const next = (currentState?.settings?.lang || 'tr') === 'tr' ? 'en' : 'tr';
  window.oer.updateSettings({ lang: next });
});

document.getElementById('pauseAllBtn').addEventListener('click', () => window.oer.pauseAll());
document.getElementById('resumeAllBtn').addEventListener('click', () => window.oer.resumeAll());
document.getElementById('clearDoneBtn').addEventListener('click', () => window.oer.clearCompleted());
document.getElementById('extBtn').addEventListener('click', () => window.oer.openExtensionFolder());
document.getElementById('updateBtn').addEventListener('click', () => window.oer.checkUpdates());

// Add Modal
const addModal = document.getElementById('addModal');
function openAddModal() {
  addModal.classList.add('open');
  document.getElementById('urlInput').focus();
}
document.getElementById('newBtn').addEventListener('click', openAddModal);
document.getElementById('cancelAddBtn').addEventListener('click', () => addModal.classList.remove('open'));
document.getElementById('startAddBtn').addEventListener('click', async () => {
  const raw = document.getElementById('urlInput').value.trim();
  if (!raw) return;
  const mode = document.getElementById('modeSelect').value;
  const quality = document.getElementById('qualitySelect').value;
  const trimStart = (document.getElementById('trimStartInput')?.value || '').trim();
  const trimEnd = (document.getElementById('trimEndInput')?.value || '').trim();
  const urls = raw.split(/\r?\n/).map((u) => u.trim()).filter(Boolean);
  for (const url of urls) {
    await window.oer.addDownload({ url, options: { mode, quality, trimStart, trimEnd } });
  }
  document.getElementById('urlInput').value = '';
  if (document.getElementById('trimStartInput')) document.getElementById('trimStartInput').value = '';
  if (document.getElementById('trimEndInput')) document.getElementById('trimEndInput').value = '';
  addModal.classList.remove('open');
});

// Settings Modal
const settingsModal = document.getElementById('settingsModal');
document.getElementById('settingsBtn').addEventListener('click', () => {
  if (currentState?.settings) {
    document.getElementById('folderInput').value = currentState.settings.downloadDir || '';
    document.getElementById('segmentsInput').value = currentState.settings.segmentCount || 12;
    document.getElementById('speedLimitInput').value = currentState.settings.speedLimitKBps || 0;
    document.getElementById('repoInput').value = currentState.settings.githubUpdateRepo || 'oerium/OER-Downlaod-Menager';
  }
  settingsModal.classList.add('open');
});
document.getElementById('closeSettingsBtn').addEventListener('click', () => settingsModal.classList.remove('open'));
document.getElementById('pickFolderBtn').addEventListener('click', async () => {
  const picked = await window.oer.pickFolder();
  if (picked) document.getElementById('folderInput').value = picked;
});
document.getElementById('saveSettingsBtn').addEventListener('click', async () => {
  await window.oer.updateSettings({
    downloadDir: document.getElementById('folderInput').value.trim(),
    segmentCount: Math.max(1, Math.min(32, parseInt(document.getElementById('segmentsInput').value, 10) || 12)),
    speedLimitKBps: Math.max(0, parseInt(document.getElementById('speedLimitInput').value, 10) || 0),
    githubUpdateRepo: document.getElementById('repoInput').value.trim() || 'oerium/OER-Downlaod-Menager'
  });
  settingsModal.classList.remove('open');
});
document.getElementById('installYtDlpBtn').addEventListener('click', async () => {
  const btn = document.getElementById('installYtDlpBtn');
  const lang = currentState?.settings?.lang || 'tr';
  const dict = I18N[lang] || I18N.tr;
  btn.disabled = true;
  btn.textContent = dict.installingYtDlp;
  const res = await window.oer.installYtDlp();
  btn.disabled = false;
  btn.textContent = dict.installYtDlp;
  if (!res.ok) alert(res.error || 'Error');
});

window.oer.onState(render);
window.oer.onOpenAddModal(openAddModal);
window.oer.getState().then(render);
