# OER Download Manager

**macOS ve Windows için sıfır maliyetli, reklamsız, çok parçalı indirme ve medya stüdyosu.**  
*Zero-cost, ad-free, multi-segment download manager & media studio for macOS and Windows.*

**Platform:** macOS (Apple Silicon & Intel) & Windows (64-bit) · **Sürüm / Version:** v1.5.1 · **Lisans / License:** MIT (Ücretsiz / Free)

[🇹🇷 Türkçe Rehber](#türkçe-indirme-ve-kurulum-rehberi) · [🇬🇧 English Guide](#english-download--installation-guide) · [⬇ Son Sürümü İndir / Download Latest (.dmg & .exe)](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)

![OER Download Manager v1.5.1 Yenilikler](docs/kurulum/07-v151-yenilikler.svg)

![OER Download Manager — 1 Dakikalık Kullanım Tanıtımı](docs/kurulum/OER-Download-Manager-Tanitim.gif)

---

## Türkçe: İndirme ve Kurulum Rehberi

### `.dmg` (macOS) ve `.exe` (Windows) Dosyaları Nerede?

Kurulum dosyaları kaynak kod klasörlerinde (`App/`, `windows/`) veya `Packages` bölümünde **değildir**. Tüm hazır kurulum paketleri GitHub sayfasının sağ sütunundaki **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** altındadır:

| İşletim Sistemi | İndirilecek Dosya (`Releases → Assets`) | Açıklama |
| :--- | :--- | :--- |
| **macOS** | `OER.Download.Manager.1.5.1.dmg` *(veya `.zip`)* | Apple Silicon & Intel uyumlu kurulum paketi |
| **Windows (Kurulumlu)** | `OER-Download-Manager-Setup-1.5.1.exe` | Windows 10/11 kurulum sihirbazı |
| **Windows (Taşınabilir)** | `OER-Download-Manager-1.5.1-Portable.exe` | Kurulum gerektirmeden doğrudan açılır |

![.dmg ve .exe Nereden İndirilir (Türkçe)](docs/kurulum/00-nereden-indirilir-tr.svg)

### `v1.5.1` Yenilikleri

- **Akıllı Medya Türü Algılama (Fotoğraf / Video):** Açılan içerik fotoğrafsa **Fotoğraf İndir**, videoysa **Video İndir** seçeneği otomatik çıkar (X/Twitter, Instagram, YouTube ve genel web).
- **YouTube A-B Döngüsü (Bölüm Tekrarlama):** YouTube oynatıcı çubuğundan başlangıç (A) ve bitiş (B) noktaları seçilerek belirli bir sahne tekrar tekrar çaldırılabilir; video değişince otomatik sıfırlanır.
- **Gönderi Bazlı X & Instagram İndirme Düğmeleri:** Köşedeki sabit yüzen düğme kaldırıldı; her gönderinin kendi temiz indirme düğmesi doğrudan doğru gönderi bağlantısını yakalar.
- **Ses Kısılma Düzeltmesi & Koşullu Güncelleme:** Oynatma olaylarında ses seviyesinin kendi kendine kısılması giderildi; üst çubuktaki Güncelle düğmesi yalnızca yeni sürüm bulunduğunda görünür.

### Öne Çıkan Özellikler

- **12 Parçalı Turbo İndirme Motoru & Canlı Hız Limiti:** Büyük dosyaları 12 paralel bağlantıya bölerek hızlandırır; Ayarlardan dilediğin an `KB/s` hız sınırı koyabilirsin (`0 = Sınırsız`).
- **Homebrew'suz Tam Otomatik Motor Kurulumu:** İlk açılışta `yt-dlp`, `deno` ve `ffmpeg` arka planda otomatik indirilir — ekstra Terminal komutu gerekmez.
- **Aralık Seçerek İndirme (Video Kes — Makas) & FFmpeg Hızlı Dönüştürme:** Videonun tamamı yerine yalnızca seçtiğin zaman aralığını indir; tamamlanan dosyaya sağ tıklayarak anında **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A** veya **Kurguya Hazır MP4 (H.264)** çıktısı al.
- **Minimalist YouTube Stüdyo Barı & Anında `.SRT`:** Oynatma hızı, fare tekerleğiyle ses, yorum gizleme, sekme duraklatma, hızlı arama, Makas (aralık kesme) ve 429 hatasız anında `.SRT` altyazı doğrudan çubukta.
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

### Where to Download `.dmg` (macOS) & `.exe` (Windows)?

Ready-to-run installers are **not** stored inside the source folders (`App/`, `windows/`) or under `Packages`. Download them directly from **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** in the right sidebar:

| Operating System | File Under `Releases → Assets` | Notes |
| :--- | :--- | :--- |
| **macOS** | `OER.Download.Manager.1.5.1.dmg` *(or `.zip`)* | Apple Silicon & Intel native app |
| **Windows (Installer)** | `OER-Download-Manager-Setup-1.5.1.exe` | Standard Windows 10/11 installer |
| **Windows (Portable)** | `OER-Download-Manager-1.5.1-Portable.exe` | Runs directly with zero installation |

![Where to Download .dmg and .exe (English)](docs/kurulum/00-where-to-download-en.svg)

### What's New in `v1.5.1`

- **Smart Photo vs. Video Detection:** Automatically displays **Download Photo** for images and **Download Video** for videos across X/Twitter, Instagram, YouTube, and general websites.
- **YouTube A-B Loop:** Set start (A) and end (B) timestamps directly in the YouTube Studio Bar to repeat any section continuously; auto-resets on video change.
- **Per-Post X & Instagram Buttons:** Replaced the fixed corner button with clean per-post download buttons that extract the exact post media URL.
- **Audio Preservation Fix & Conditional Update:** Fixed unexpected volume drops during playback events; header Update button now appears only when a new release is available.

### Key Highlights

- **12-Segment Turbo Engine & Live Speed Limit:** Splits large files across 12 parallel connections with pause/resume and real-time `KB/s` bandwidth throttling (`0 = Unlimited`).
- **Automatic Helper Setup (No Homebrew Needed):** Automatically downloads and verifies `yt-dlp`, `deno`, and `ffmpeg` in the background on first launch.
- **Video Trim (Scissors) & Right-Click FFmpeg Quick Convert:** Download only a selected time range (`MM:SS – MM:SS`) and convert completed media to **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A**, or **Edit-Ready MP4 (H.264)**.
- **Minimalist YouTube Studio Bar & Instant `.SRT`:** Speed cycling, mouse-wheel volume, hide comments, pause-on-tab-blur, quick search, trim popover, and 429-free in-browser `.SRT` subtitles.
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
- **Browser Extension (`Extension/`):** Single shared WebExtension (v1.5.0) communicating with both macOS and Windows apps over loopback.
