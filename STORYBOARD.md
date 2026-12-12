# OER Download Manager — Tasarım Storyboard & Teknik Mimari

**Sürüm:** 1.0.0 (GitHub Releases otomatik güncelleme destekli)  

## 1. Kullanıcı Akış Hikayesi (Storyboard)

### Sahne 1: Menü Çubuğunda Sessiz Yaşam
- Uygulama Mac açılışında Dock ikonu olmadan menü çubuğunda başlar, yerel köprü (`127.0.0.1:48219`) her zaman hazırdır.
- Tarayıcıda bir indirme veya eklenti butonu tetiklendiğinde uygulama kapalıysa `NativeHost` üzerinden otomatik uyanır.

### Sahne 2: YouTube Üzerinde Addoncrop Tarzı OER Studio Çubuğu
- Kullanıcı herhangi bir YouTube videosunu açtığında video başlığının hemen altında **OER Studio** çubuğu belirir:
  - **Kalite / Format Seçici:** `4K MP4`, `1080p MP4`, `720p MP4`, `Müzik MP3`, `Ses WAV`, `Ses M4A`
  - **Kırpma (Trim):** Başlangıç (`0:00`) ve Bitiş (`1:30`) saniyesi yazarak sadece o kesiti indirme
  - **`.SRT` Altyazı Butonu:** Tek tıkla Türkçe/İngilizce altyazıyı `.srt` olarak kaydetme
  - **`Kapak` Butonu:** En yüksek çözünürlüklü HD kapak görselini (`.jpg`) kaydetme
  - **`Kare` Butonu:** Oynatıcıdaki anlık kareden kayıpsız `.png` ekran görüntüsü alma
  - **`Tekrar` Butonu:** Videoyu döngüye (Loop) alma
  - **`Playlist` Butonu:** URL'de `list=` varsa tüm oynatma listesini numaralı klasöre indirme

### Sahne 3: Instagram Üzerinde Tek Tık İndirme
- Akıştaki her gönderi ve Reel kartında **`⬇ OER İndir`** butonu görünür.
- Hikayeler (`/stories/`), Tekil Gönderi (`/p/`), Reel (`/reel/`) ve Profil (`/@kullanici`) sayfalarında sağ altta yüzen akıllı aksiyon butonu çıkar.
- Tıklandığında tarayıcıdaki aktif Instagram çerezleri otomatik olarak OER Download Manager'a aktarılır; Reels `yt-dlp` ile, fotoğraf/carousel/hikaye/profil ise `gallery-dl` ile `@kullanici` alt klasörüne indirilir.

### Sahne 4: Yeni İndirme Penceresi (Akıllı Algılama)
- Panodan link yapıştırıldığında tür otomatik algılanır:
  - **Instagram linki** → 5'li mod seçici (`Otomatik / Reels / Fotoğraf-Carousel / Hikaye-Öne Çıkan / Tüm Profil`)
  - **YouTube / Playlist linki** → Video / MP3 / WAV / M4A / `.SRT` / Kapak seçici + Trim başlangıç–bitiş + Playlist sıra aralığı (`1-5,8`)
  - **Doğrudan dosya / Magnet** → 1–16 paralel bağlantı veya `.torrent` dosya seçimi

### Sahne 5: Ayarlar, Site Girişi ve GitHub Güncelleme
- **Ayarlar → Genel:** Hız limiti (KB/s), otomatik klasörleme, GitHub güncelleme deposu (`okanerdagi/oer-download-manager`) ve tek tıkla yeni sürüm denetimi.
- **Ayarlar → Video:** Tek tıkla **YouTube Giriş** ve **Instagram Giriş** (uygulama içi WebKit çerez yöneticisi), `yt-dlp`, `deno`, `ffmpeg` ve `gallery-dl` durum kontrolü.
