# OER Download Manager

**macOS ve Windows için sıfır maliyetli, reklamsız, çok parçalı indirme ve medya stüdyosu.**

**Platform:** macOS (Apple Silicon & Intel) & Windows · **Sürüm:** v1.2.1 · **Lisans:** Ücretsiz & Açık Kaynak

![OER Download Manager — 1 Dakikalık Kullanım Tanıtımı](docs/kurulum/OER-Download-Manager-Tanitim.gif)

---

## Öne Çıkan Özellikler

- **12 Parçalı Turbo İndirme Motoru:** Büyük dosyaları 12 paralel bağlantıya bölerek hızlandırır; duraklatma ve kaldığı yerden devam etme desteklidir.
- **Canlı Hız Limiti:** Ayarlardan dilediğin an `KB/s` cinsinden bant genişliği sınırı koyabilirsin (`0 = Sınırsız`). Hem HTTP hem video indirmelerinde anında geçerlidir.
- **Aralık Seçerek İndirme (Trim):** Uzun bir YouTube veya sosyal medya videosunun tamamını indirmek yerine yalnızca seçtiğin `01:15 – 02:45` zaman aralığını kare hassasiyetiyle indir.
- **Tek Tık FFmpeg Hızlı Dönüştürme:** İndirirken veya tamamlanan dosyaya sağ tıklayarak anında **MP3 (320 kbps)**, **WAV (48 kHz Kayıpsız Kurgu Sesi)**, **M4A (AAC)** veya **Kurguya Hazır MP4 (H.264)** çıktısı al.
- **Minimalist YouTube Stüdyo Barı & Anında `.SRT`:** Video sayfasında 12 pratik araç ve 429 hız sınırına takılmadan tarayıcı içi anında `.SRT` altyazı dönüştürme.
- **Instagram + 11 Sosyal Medya Platformu:** YouTube (Video & Playlist), Instagram (Reels, Fotoğraf, Albüm, Hikaye, Profil), Vimeo, Facebook, LinkedIn, Behance, Twitter/X, TikTok, Pinterest, Reddit ve Twitch desteği.
- **Canlı Türkçe ↔ İngilizce Arayüz & Otomatik Güncelleme:** Üst çubuktan tek tıkla dil değiştir; yeni sürümler Releases sayfasından ücretsiz kontrol edilir.

---

## 1. macOS Kurulumu

1. **Releases** sayfasından `OER Download Manager .dmg` (veya `.zip`) dosyasını indir.
2. **OER Download Manager** uygulamasını **Applications (Uygulamalar)** klasörüne sürükle.
3. İlk açılışta macOS güvenlik uyarısı çıkarsa uygulamaya **Sağ Tık → Aç** seçeneğini kullan (bir kez onaylaman yeterli).

![macOS Kurulum Rehberi](docs/kurulum/01-macos-kurulum.svg)

## 2. Windows Kurulumu

1. **Releases** sayfasından `OER Download Manager Setup .exe` (veya kurulumsuz `Portable .exe`) dosyasını indir.
2. Windows SmartScreen mavi uyarı ekranı çıkarsa **Ek bilgi → Yine de çalıştır** adımlarını izle.
3. Uygulama açılınca **Ayarlar → yt-dlp İndir / Güncelle** butonuna bir kez tıklayarak video motorunu tek tıkla kur.

![Windows Kurulum Rehberi](docs/kurulum/02-windows-kurulum.svg)

## 3. Tarayıcı Eklentisi Kurulumu

Chrome, Edge, Opera, Brave ve Firefox ile tam uyumludur (`127.0.0.1:48219` yerel köprüsü):

1. Uygulama içinden **Ayarlar → Tarayıcı Eklentisi** klasörünü aç.
2. Tarayıcında `chrome://extensions` (veya `edge://extensions`) adresine git ve sağ üstten **Geliştirici Modu**'nu aç.
3. **Paketlenmemiş öğe yükle** butonuna tıklayıp eklenti klasörünü seç.

![Tarayıcı Eklentisi Kurulum Rehberi](docs/kurulum/03-tarayici-eklentisi.svg)

## 4. Aralık Seçerek İndirme & FFmpeg Hızlı Dönüştürme

![Aralık Seçerek İndirme ve Hızlı Dönüştürme](docs/kurulum/04-aralik-ve-donusturme.svg)

## 5. YouTube Stüdyo Barı & 12 Sosyal Medya Platformu

![YouTube Stüdyo Barı ve Sosyal Medya](docs/kurulum/05-youtube-ve-sosyal-medya.svg)

## 6. 12 Parçalı Turbo Motor, Canlı Hız Limiti & Ayarlar

![Turbo Motor, Canlı Hız Limiti ve Ayarlar](docs/kurulum/06-turbo-hiz-ve-ayarlar.svg)

---

## Teknik Mimari

- **macOS (`App/`):** Yerel Swift / SwiftUI, menü çubuğu simgesi, 12 parçalı dinamik indirme motoru, FFmpeg / yt-dlp / aria2c / gallery-dl entegrasyonu.
- **Windows (`windows/`):** Electron masaüstü uygulaması, sistem tepsisi, macOS ile ortak tarayıcı köprüsü ve tek tık `yt-dlp.exe` kurulumu.
- **Tarayıcı Eklentisi (`Extension/`):** Tek ortak eklenti paketi; iki platformla da aynı yerel protokol üzerinden konuşur.
