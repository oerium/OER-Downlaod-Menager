<div align="center">

<img src="docs/showcase/hero-showcase.jpg" alt="OER Download Manager v1.0.0 — macOS Universal & Windows Showcase" width="100%" />

# OER Download Manager

**109× Anında Başlatma (`0.39s`) · Akıllı Tarayıcı Eklentisi · 1:1 macOS & Windows Paritesi**  
**109× Instant Startup (`0.39s`) · Smart Browser Extension · 1:1 macOS & Windows Parity**

[![Version](https://img.shields.io/badge/release-v1.0.0-0ea5e9?style=for-the-badge)](https://github.com/oerium/OER-Downlaod-Menager/releases/tag/v1.0.0)
[![Startup](https://img.shields.io/badge/startup-0.39s%20(109×%20faster)-10b981?style=for-the-badge)](#highlights)
[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20%26%20Intel-111827?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg)
[![Windows](https://img.shields.io/badge/Windows-64--bit%20Setup%20%26%20Portable-2563eb?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe)
[![License](https://img.shields.io/badge/license-MIT%20(Free)-6366f1?style=for-the-badge)](#architecture)

<br />

**[⬇ macOS Universal (.dmg)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg)** &nbsp;·&nbsp;
**[⬇ Windows Setup (.exe)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe)** &nbsp;·&nbsp;
**[⬇ Windows Portable (.exe)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe)** &nbsp;·&nbsp;
**[🧩 Extension v1.0.0 (.zip)](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip)**

[🇹🇷 Türkçe Rehber](#turkce-rehber) &nbsp;·&nbsp; [🇬🇧 English Guide](#english-guide) &nbsp;·&nbsp; [📦 Tüm Sürümler / Releases](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)

</div>

---

<a id="highlights"></a>

<div align="center">

### Canlı Önizleme / Live Demo

<img src="docs/showcase/download-demo.gif" alt="OER Download Manager v1.0.0 — 109x Instant Startup, YouTube 4K, Shorts, Instagram & X Demo" width="92%" />

</div>

### Neden OER Download Manager v1.0.0? / Why v1.0.0?

| ⚡ 109× Instant Startup (`0.39s`) | 🧩 Smart Browser Extension (`v1.0.0`) | 🖥️ 1:1 macOS & Windows Parity |
| :--- | :--- | :--- |
| **`yt-dlp-onedir`** mimarisiyle tek dosya açma gecikmesi olmadan **`0.39s`** başlangıç.<br/>*Zero single-file extraction lag — launches in `0.39s`.* | **YouTube 4K + SponsorBlock** (sponsor/reklam/tanıtım otomatik atlama) ve **YouTube Shorts** tek tıkla indirme.<br/>*YouTube 4K + auto SponsorBlock skip & 1-click Shorts capture.* | **macOS Universal** (Apple Silicon & Intel) ve **Windows 64-bit** (Setup + Portable) birebir özellik eşliği.<br/>*Full feature parity across macOS Universal & Windows 64-bit.* |
| **Sıfır Kurulum Sürtünmesi:** `yt-dlp`, `FFmpeg`, `Deno`, `gallery-dl` ve `aria2c` arka planda otomatik kurulur.<br/>*Zero-friction auto tool installer — no Homebrew or terminal needed.* | **Instagram Reels/Posts** & **X/Twitter** akışından doğrudan yakalama + akıllı **cookie scope merging**.<br/>*Direct Instagram & X/Twitter feed capture with cookie scope merging.* | **8 Vurgu Rengi**, Açık/Koyu/Sistem teması, anlık **TR ↔ EN** arayüz ve **SHA-256 doğrulamalı** otomatik güncelleyici.<br/>*8 accent colors, Light/Dark/System themes, TR/EN UI & SHA-256 verified auto-updater.* |

---

<a id="turkce-rehber"></a>

## 🇹🇷 Türkçe: İndirme ve Kurulum Rehberi

Bağlantıyı yapıştır veya tarayıcıdaki indirme düğmesini kullan. Videonun tamamını, seçtiğin bir bölümü ya da yalnızca sesi kaydet.

> [!IMPORTANT]
> **Önemli Güncelleme Notu (`v1.5.x` → `v1.0.0`):** Eski `v1.5.x` kurulumları (ve `v1.5.3` tarayıcı eklentisi) sürüm numarası sıfırlandığı için otomatik olarak `v1.0.0` sürümüne geçmez; bu geçiş için aşağıdaki bağlantılardan tek seferlik manuel kurulum yapman gerekir. `v1.0.0` kurulduktan sonra `v1.0.1+` sürümleri **SHA-256 doğrulamalı otomatik güncelleyici** ile normal şekilde güncellenir.

### Doğrudan İndirme (`v1.0.0`)

Kurulum dosyaları kaynak kod klasörlerinde (`App/`, `windows/`) veya `Packages` bölümünde **değildir**. Doğrudan aşağıdaki bağlantılardan veya **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)** altından indirebilirsin:

| Platform / Paket | Doğrudan İndirme (`v1.0.0`) | Açıklama |
| :--- | :--- | :--- |
| **macOS Universal** | [OER.Download.Manager.1.0.0.dmg](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg) | Apple Silicon & Intel uyumlu yerel Swift/SwiftUI kurulum paketi |
| **Windows (Kurulumlu)** | [OER-Download-Manager-Setup-1.0.0.exe](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe) | Windows 10/11 64-bit kurulum sihirbazı |
| **Windows (Taşınabilir)** | [OER-Download-Manager-1.0.0-Portable.exe](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe) | Kurulum gerektirmeden doğrudan açılır |
| **Tarayıcı Eklentisi** | [OER-Download-Manager-Extension-v1.0.0.zip](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip) | Chrome, Edge, Brave, Opera ve Firefox uyumlu WebExtension (`v1.0.0`) |

![Aralık seçerek indirme ve v1.0.0 akışı (Türkçe)](docs/kurulum/1.0.0-tr.svg)

### `v1.0.0` Öne Çıkan Özellikler

- **⚡ 109× Anında Başlatma (`0.39s`) & Sıfır Kurulum Sürtünmesi:** `yt-dlp-onedir` ile tek dosya açma gecikmesini ortadan kaldırır. İlk açılışta `yt-dlp`, `FFmpeg`, `Deno`, `gallery-dl` ve `aria2c` arka planda otomatik indirilir ve doğrulanır — Homebrew veya Terminal gerekmez.
- **🧩 Akıllı Tarayıcı Eklentisi (`v1.0.0`):**
  - **YouTube 4K + SponsorBlock:** Oynatma sırasında sponsor, tanıtım, özel erişim ve etkileşim bölümlerini varsayılan olarak otomatik atlar; anında `.SRT` altyazı, hız kontrolü ve minimalist Stüdyo Barı sunar.
  - **YouTube Shorts:** Video üzerinde tek tıkla İndir düğmesi; uzun videolarda **Makas** ile yalnızca istediğin aralığı (ör. `00:14 – 00:46`) indir.
  - **Instagram Reels / Gönderiler & X / Twitter:** Akıştan doğrudan yakalama. Instagram'da müzik kredisi yerine gönderi hedeflenir; X'te tekil gönderilerdeki eksik ve fotoğraflardaki çift düğme sorunu düzeltildi.
  - **Cookie Scope Merging:** Oturum çerezlerini kapsam bazlı akıllıca birleştirir; ilk bağlantı IPv4 ile denenir ve YouTube'a özel yardımcılar diğer sitelerde başlatılmaz.
- **🚀 12 Parçalı Turbo Motor & Canlı Hız Limiti:** Büyük dosyaları 12 paralel bağlantıya böler; Ayarlardan dilediğin an `KB/s` hız sınırı koyabilirsin (`0 = Sınırsız`).
- **✂️ Makas ile Aralık Kesme & FFmpeg Hızlı Dönüştürme:** Tamamlanan dosyaya sağ tıklayarak anında **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A** veya **Kurguya Hazır MP4 (H.264)** çıktısı al.
- **🎨 1:1 macOS & Windows Paritesi:** 8 vurgu rengi, Açık / Koyu / Sistem görünüm modu, canlı **TR ↔ EN** dil geçişi, 12 platform desteği (YouTube, Instagram, X/Twitter, TikTok, Vimeo, Facebook, LinkedIn, Behance, Pinterest, Reddit, Twitch) ve **SHA-256 doğrulamalı otomatik güncelleme**.

### Hızlı Kurulum Adımları

1. **macOS:** [`OER.Download.Manager.1.0.0.dmg`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg) dosyasını aç, uygulamayı **Applications (Uygulamalar)** klasörüne sürükle. İlk açılışta güvenlik uyarısı çıkarsa **Sağ Tık → Aç** ile bir kez onayla.
2. **Windows:** [`Setup-1.0.0.exe`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe) veya [`Portable.exe`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe) dosyasını çalıştır. SmartScreen uyarısı çıkarsa **Ek bilgi → Yine de çalıştır** adımlarını izle.
3. **Tarayıcı Eklentisi (`127.0.0.1:48219`):** [`Extension-v1.0.0.zip`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip) paketini çıkar (veya uygulama içinden **Ayarlar → Tarayıcı Eklentileri → Eklenti Klasörünü Göster** seçeneğini aç), tarayıcında `chrome://extensions` (veya `edge://extensions` / `brave://extensions`) sayfasında **Geliştirici Modu**'nu açıp **Paketlenmemiş öğe yükle** ile klasörü seç. Güncellemeden sonra açık X sekmelerini yenile.

<details>
<summary>📸 <strong>Görsel Kurulum & Özellik Rehberlerini Genişlet (SVG + 1 Dakikalık Tanıtım)</strong></summary>

<br />

![OER Download Manager — 1 Dakikalık Kullanım Tanıtımı](docs/kurulum/OER-Download-Manager-Tanitim.gif)

![.dmg ve .exe Nereden İndirilir (Türkçe)](docs/kurulum/00-nereden-indirilir-tr.svg)

![macOS Kurulum Rehberi](docs/kurulum/01-macos-kurulum.svg)

![Windows Kurulum Rehberi](docs/kurulum/02-windows-kurulum.svg)

![Tarayıcı Eklentisi Kurulum Rehberi](docs/kurulum/03-tarayici-eklentisi.svg)

![Aralık Seçerek İndirme ve Hızlı Dönüştürme](docs/kurulum/04-aralik-ve-donusturme.svg)

![YouTube Stüdyo Barı ve Sosyal Medya](docs/kurulum/05-youtube-ve-sosyal-medya.svg)

![Turbo Motor, Canlı Hız Limiti ve Ayarlar](docs/kurulum/06-turbo-hiz-ve-ayarlar.svg)

</details>

---

<a id="english-guide"></a>

## 🇬🇧 English: Download & Installation Guide

Paste a link or click the in-browser download button. Save the full video, a trimmed clip, or audio-only in seconds.

> [!IMPORTANT]
> **Manual Upgrade Note (`v1.5.x` → `v1.0.0`):** Legacy `v1.5.x` installations (and the `v1.5.3` browser extension) will not auto-downgrade to `v1.0.0` and require a one-time manual install using the links below. Once on `v1.0.0`, future `v1.0.1+` releases auto-update normally with **SHA-256 verification**.

### Direct Downloads (`v1.0.0`)

Ready-to-run installers are **not** stored inside the source folders (`App/`, `windows/`) or under `Packages`. Download them directly below or from **[Releases → Latest → Assets](https://github.com/oerium/OER-Downlaod-Menager/releases/latest)**:

| Platform / Package | Direct Download (`v1.0.0`) | Notes |
| :--- | :--- | :--- |
| **macOS Universal** | [OER.Download.Manager.1.0.0.dmg](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg) | Native Apple Silicon & Intel Swift/SwiftUI app |
| **Windows (Installer)** | [OER-Download-Manager-Setup-1.0.0.exe](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe) | Standard 64-bit Windows 10/11 installer |
| **Windows (Portable)** | [OER-Download-Manager-1.0.0-Portable.exe](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe) | Zero-install portable executable |
| **Browser Extension** | [OER-Download-Manager-Extension-v1.0.0.zip](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip) | Chrome, Edge, Brave, Opera & Firefox WebExtension (`v1.0.0`) |

![Download a clip and v1.0.0 workflow (English)](docs/kurulum/1.0.0-en.svg)

### Key Highlights (`v1.0.0`)

- **⚡ 109× Instant Startup (`0.39s`) & Zero-Friction Auto Tool Installer:** Powered by **`yt-dlp-onedir`** for instant cold starts. Automatically downloads and verifies `yt-dlp`, `FFmpeg`, `Deno`, `gallery-dl`, and `aria2c` in the background on first launch — no Homebrew or manual CLI setup required.
- **🧩 Smart Browser Extension (`v1.0.0`):**
  - **YouTube 4K + SponsorBlock:** Automatically skips sponsor, self-promotion, exclusive access, and interaction segments during playback; includes the minimalist YouTube Studio Bar and instant `.SRT` subtitle capture.
  - **YouTube Shorts 1-Click Download:** Native download button right on Shorts, plus the **Scissors** tool for range clipping (`MM:SS – MM:SS`) on full-length videos.
  - **Instagram Reels/Posts & X/Twitter Feed Capture:** Direct post-level capture (targets the Instagram post instead of music credits; fixes missing buttons on single X posts and duplicate buttons on photos). On macOS, eligible posts get an automatic fallback attempt if the primary tool produces no output.
  - **Cookie Scope Merging:** Smart cookie scope merging for authenticated feeds, IPv4-first connections, and YouTube-only helper isolation.
- **🚀 12-Segment Turbo Engine & Live Speed Limit:** Splits large downloads across 12 parallel connections with pause/resume and real-time `KB/s` bandwidth throttling (`0 = Unlimited`).
- **✂️ Clip Trimming & FFmpeg Quick Convert:** Right-click any completed file to convert to **MP3 (320 kbps)**, **WAV (48 kHz)**, **M4A**, or **Edit-Ready MP4 (H.264)**.
- **🎨 1:1 macOS Universal + Windows Parity:** 8 accent colors, Light/Dark/System appearance modes, live **TR ↔ EN** UI switching, 12 supported platforms (YouTube, Instagram, X/Twitter, TikTok, Vimeo, Facebook, LinkedIn, Behance, Pinterest, Reddit, Twitch), and a **SHA-256 verified auto-updater**.

### Quick Install

- **macOS:** Open [`OER.Download.Manager.1.0.0.dmg`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER.Download.Manager.1.0.0.dmg), drag **OER Download Manager** into **Applications**, and on first launch use **Right-Click → Open**.
- **Windows:** Run [`OER-Download-Manager-Setup-1.0.0.exe`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Setup-1.0.0.exe) or [`OER-Download-Manager-1.0.0-Portable.exe`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-1.0.0-Portable.exe). If Windows SmartScreen appears, click **More info → Run anyway**.
- **Browser Extension (Chrome / Brave / Edge / Opera / Firefox):** Extract [`OER-Download-Manager-Extension-v1.0.0.zip`](https://github.com/oerium/OER-Downlaod-Menager/releases/download/v1.0.0/OER-Download-Manager-Extension-v1.0.0.zip) (or open **Settings → Browser Extensions → Show Plugin Folder**), enable **Developer Mode** at `chrome://extensions`, and click **Load unpacked**. Refresh open X tabs after updating.

<details>
<summary>📸 <strong>Where to Download Visual Guide (English)</strong></summary>

<br />

![Where to Download .dmg and .exe (English)](docs/kurulum/00-where-to-download-en.svg)

</details>

---

<a id="architecture"></a>

## Teknik Mimari / Architecture

| Bileşen / Component | Dizin / Path | Teknoloji & Sorumluluk / Stack & Responsibilities |
| :--- | :--- | :--- |
| **macOS App** | `App/` | Native Swift / SwiftUI (Apple Silicon & Intel Universal), Menu Bar Extra, 12-segment dynamic engine, bundled `yt-dlp-onedir` (`0.39s`), auto-managed `yt-dlp` / `FFmpeg` / `Deno` / `gallery-dl` / `aria2c`, SHA-256 verified auto-updater. |
| **Windows App** | `windows/` | Electron 64-bit desktop app (Setup & Portable), System Tray, 1:1 UI/theme/language parity, auto tool installer, SHA-256 verified auto-updater, shared `127.0.0.1:48219` loopback bridge. |
| **Browser Extension** | `Extension/` | Single shared WebExtension (`v1.0.0`) for Chrome, Edge, Brave, Opera & Firefox — YouTube 4K + SponsorBlock, Shorts 1-click, Instagram & X/Twitter feed capture, cookie scope merging over `127.0.0.1:48219`. |
