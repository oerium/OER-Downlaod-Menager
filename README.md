# OER Download Manager

Bağlantıyı yapıştır veya tarayıcıdaki indirme düğmesini kullan. Videonun tamamını, seçtiğin bir bölümü ya da yalnızca sesi kaydet.

[macOS DMG](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg) · [Windows Setup](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe) · [Windows Portable](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe) · [Extension ZIP](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip)

**Platform:** macOS (Apple Silicon & Intel) & Windows (64-bit) · **Sürüm / Version:** v1.0.0 · **Lisans / License:** MIT (Ücretsiz / Free)

[🇹🇷 Türkçe Rehber](#türkçe-indirme-ve-kurulum-rehberi) · [🇬🇧 English Guide](#english-download--installation-guide) · [⬇ Son Sürümü İndir / Download Latest (.dmg & .exe)](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)

![Aralık seçerek indirme](docs/kurulum/1.0.0-tr.svg)

![OER Download Manager — 1 Dakikalık Kullanım Tanıtımı](docs/kurulum/OER-Download-Manager-Tanitim.gif)

---

## Türkçe: İndirme ve Kurulum Rehberi

### `.dmg` (macOS) ve `.exe` (Windows) Dosyaları Nerede?

Kurulum dosyaları kaynak kod klasörlerinde (`App/`, `windows/`) veya `Packages` bölümünde **değildir**. Tüm hazır kurulum paketleri GitHub sayfasının sağ sütunundaki **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** altındadır:

| İşletim Sistemi | İndirilecek Dosya (`Releases → Assets`) | Açıklama |
| :--- | :--- | :--- |
| **macOS** | `OER.Download.Manager.1.0.0.dmg` *(veya `.zip`)* | Apple Silicon & Intel uyumlu kurulum paketi |
| **Windows (Kurulumlu)** | `OER-Download-Manager-Setup-1.0.0.exe` | Windows 10/11 kurulum sihirbazı |
| **Windows (Taşınabilir)** | `OER-Download-Manager-1.0.0-Portable.exe` | Kurulum gerektirmeden doğrudan açılır |

![.dmg ve .exe Nereden İndirilir (Türkçe)](docs/kurulum/00-nereden-indirilir-tr.svg)

### 1.0.0 · X / Twitter ve Aralık Seçerek İndirme

> **Önemli Güncelleme Notu (`v1.5.x` → `v1.0.0`):** Eski `v1.5.x` kurulumları (ve `v1.5.3` tarayıcı eklentisi) sürüm numarası sıfırlandığı için otomatik olarak `v1.0.0` sürümüne geçmez; bu geçiş için yukarıdaki bağlantılardan tek seferlik manuel kurulum yapman gerekir. `v1.0.0` kurulduktan sonra `v1.0.1+` sürümleri normal şekilde otomatik güncellenir.

- **X / Twitter:** Tekil gönderilerde eksik indirme düğmesi ve bazı fotoğraflarda çift düğme sorunu düzeltildi. Güncellemeden sonra açık X sekmelerini yenile.

- **YouTube Shorts** videosunda İndir düğmesini kullan. Uzun videolarda Makas ile başlangıç ve bitişi seç. Örneğin 00:14 ile 00:46 arasını seçersen 32 saniyelik bölüm alırsın.
- **Instagram ve X** gönderilerinde indirmeyi doğrudan gönderiden başlat. Instagram’da müzik bağlantısı yerine gönderi seçilir. Mac’te ilk araç dosya üretemezse uygun gönderilerde ikinci araç bir kez denenir.
- **macOS** paketinde yt-dlp hazır gelir. İlk bağlantı IPv4 ile denenir. YouTube’a özel yardımcılar diğer sitelerde başlatılmaz.
- **SponsorBlock** tarayıcıda varsayılan olarak açıktır. Oynatma sırasında sponsor, tanıtım, özel erişim ve etkileşim bölümlerini atlar. Dosyadan bölüm kesmek için Makas’ı kullan.

### Öne Çıkan Özellikler

- **12 Parçalı Turbo İndirme Motoru & Canlı Hız Limiti:** Büyük dosyaları 12 paralel bağlantıya bölerek hızlandırır; Ayarlardan dilediğin an `KB/s` hız sınırı koyabilirsin (`0 = Sınırsız`).
- **Homebrew'suz Tam Otomatik Motor Kurulumu:** İlk açılışta `yt-dlp`, `deno` ve `ffmpeg` arka planda otomatik indirilir — ekstra Terminal komutu gerekmez.
- **Aralık Seçerek İndirme (Video Kes — Makas) & FFmpeg Hızlı Dönüştürme:** Videonun tamamı yerine yalnızca seçtiğin zaman aralığını indir; tamamlanan dosyaya sağ tıklayarak anında **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A** veya **Kurguya Hazır MP4 (H.264)** çıktısı al.
- **Minimalist YouTube Stüdyo Barı & Anında `.SRT`:** Oynatma hızı, fare tekerleğiyle ses, yorum gizleme, sekme duraklatma, hızlı arama, Makas (aralık kesme) ve anında `.SRT` altyazı doğrudan çubukta.
- **Instagram + 11 Sosyal Medya Platformu:** YouTube (Video & Playlist), Instagram (Reels, Fotoğraf, Albüm, Hikaye, Profil), Vimeo, Facebook, LinkedIn, Behance, Twitter/X, TikTok, Pinterest, Reddit ve Twitch.
- **8 Renk Teması + Sistem/Açık/Koyu Görünüm Modu & Canlı TR ↔ EN:** Ayarlar → Genel altından 8 vurgu rengi, görünüm modu ve dil anında değiştirilir.

### 1. macOS Kurulumu

1. **[Releases → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** altından `OER Download Manager .dmg` (veya `.zip`) dosyasını indir.
2. **OER Download Manager** uygulamasını **Applications (Uygulamalar)** klasörüne sürükle.
3. İlk açılışta macOS güvenlik uyarısı çıkarsa uygulamaya **Sağ Tık → Aç** seçeneğini kullan (bir kez onaylaman yeterli).

![macOS Kurulum Rehberi](docs/kurulum/01-macos-kurulum.svg)

### 2. Windows Kurulumu

1. **[Releases → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** altından `OER-Download-Manager-Setup.exe` (veya kurulumsuz `Portable.exe`) dosyasını indir.
2. Windows SmartScreen mavi uyarı ekranı çıkarsa **Ek bilgi → Yine de çalıştır** adımlarını izle.
3. Uygulama açılınca video motoru tek tıkla kurulur ve tarayıcı köprüsü otomatik başlar.

![Windows Kurulum Rehberi](docs/kurulum/02-windows-kurulum.svg)

### 3. Tarayıcı Eklentisi Kurulumu

Chrome, Edge, Opera, Brave ve Firefox ile tam uyumludur (`127.0.0.1:48219` yerel köprüsü):

[Eklenti ZIP paketini](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip) çıkar veya aşağıdaki adımlarla uygulamadaki klasörü kullan.

1. Uygulama içinden **Ayarlar → Tarayıcı Eklentileri → Eklenti Klasörünü Göster** seçeneğini aç.
2. Tarayıcında `chrome://extensions` (veya `edge://extensions` / `brave://extensions`) adresine git ve sağ üstten **Geliştirici Modu**'nu aç.
3. **Paketlenmemiş öğe yükle** butonuna tıklayıp eklenti klasörünü seç.

![Tarayıcı Eklentisi Kurulum Rehberi](docs/kurulum/03-tarayici-eklentisi.svg)

### 4. Özellik Görselleri

![Aralık Seçerek İndirme ve Hızlı Dönüştürme](docs/kurulum/04-aralik-ve-donusturme.svg)

![YouTube Stüdyo Barı ve Sosyal Medya](docs/kurulum/05-youtube-ve-sosyal-medya.svg)

![Turbo Motor, Canlı Hız Limiti ve Ayarlar](docs/kurulum/06-turbo-hiz-ve-ayarlar.svg)

---

## English: Download & Installation Guide

Paste a link or use the browser extension. Save the full video, a selected clip or just the audio.

![Download a clip](docs/kurulum/1.0.0-en.svg)

### Where to Download `.dmg` (macOS) & `.exe` (Windows)?

Ready-to-run installers are **not** stored inside the source folders (`App/`, `windows/`) or under `Packages`. Download them directly from **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** in the right sidebar:

| Operating System | File Under `Releases → Assets` | Notes |
| :--- | :--- | :--- |
| **macOS** | `OER.Download.Manager.1.0.0.dmg` *(or `.zip`)* | Apple Silicon & Intel native app |
| **Windows (Installer)** | `OER-Download-Manager-Setup-1.0.0.exe` | Standard Windows 10/11 installer |
| **Windows (Portable)** | `OER-Download-Manager-1.0.0-Portable.exe` | Runs directly with zero installation |

![Where to Download .dmg and .exe (English)](docs/kurulum/00-where-to-download-en.svg)

### 1.0.0 · X / Twitter & Download a Clip

> **Manual Upgrade Note (`v1.5.x` → `v1.0.0`):** Legacy `v1.5.x` installations (and the `v1.5.3` browser extension) will not auto-downgrade to `v1.0.0` and require a one-time manual install using the links above. Once on `v1.0.0`, future `v1.0.1+` releases auto-update normally.

- **X / Twitter:** Fixed missing download buttons on individual posts and duplicate buttons on photos. Refresh open X tabs after updating.

- **YouTube Shorts** has a download button on the video. For a clip, use the scissors tool to set start and end times. Selecting 00:14 to 00:46 gives you 32 seconds.
- **Instagram and X** downloads start from the post. Instagram targets the post instead of the music credit. On Mac, eligible posts get one fallback attempt if the first tool produces no files.
- **macOS** includes a ready-to-run yt-dlp bundle. The first connection uses IPv4. YouTube-specific helpers only run for YouTube.
- **SponsorBlock** is on by default in the extension. It skips sponsor, self-promotion, exclusive access and interaction segments during playback. Use the scissors tool to trim a saved file.

### Key Highlights

- **12-Segment Turbo Engine & Live Speed Limit:** Splits large files across 12 parallel connections with pause/resume and real-time `KB/s` bandwidth throttling (`0 = Unlimited`).
- **Automatic Helper Setup (No Homebrew Needed):** Automatically downloads and verifies `yt-dlp`, `deno`, and `ffmpeg` in the background on first launch.
- **Video Trim (Scissors) & Right-Click FFmpeg Quick Convert:** Download only a selected time range (`MM:SS – MM:SS`) and convert completed media to **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A**, or **Edit-Ready MP4 (H.264)**.
- **Minimalist YouTube Studio Bar & Instant `.SRT`:** Speed cycling, mouse-wheel volume, hide comments, pause-on-tab-blur, quick search, trim popover, and in-browser `.SRT` subtitles.
- **12 Platforms Supported:** YouTube, Instagram (Reels, Photos, Carousels, Stories, Profiles), Vimeo, Facebook, LinkedIn, Behance, Twitter/X, TikTok, Pinterest, Reddit, and Twitch.
- **8 Accent Themes + System/Light/Dark Mode & Live TR/EN:** Switch appearance, color theme, and language live under **Settings → General**.

### Quick Install

- **macOS:** Open the `.dmg` from **[Releases](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)**, drag **OER Download Manager** to **Applications**, and on first launch use **Right-Click → Open**.
- **Windows:** Run `Setup.exe` or `Portable.exe` from **[Releases](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)**. If Windows SmartScreen appears, click **More info → Run anyway**.
- **Browser Extension (Chrome / Brave / Edge / Opera / Firefox):** Open **Settings → Browser Extensions → Show Plugin Folder**, enable **Developer Mode** at `chrome://extensions`, and click **Load unpacked**.

---

## Teknik Mimari / Architecture

- **macOS (`App/`):** Native Swift / SwiftUI, menu bar extra, 12-segment dynamic downloader, automatic `yt-dlp` / `deno` / `ffmpeg` / `gallery-dl` integration.
- **Windows (`windows/`):** Electron 64-bit desktop app, system tray, shared `127.0.0.1:48219` local bridge.
- **Browser Extension (`Extension/`):** Single shared WebExtension (v1.0.0) communicating with both macOS and Windows apps over loopback.
