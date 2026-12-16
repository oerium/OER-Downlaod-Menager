import SwiftUI
import AppKit
import ServiceManagement

struct SettingsView: View {
    @EnvironmentObject var settings: AppSettings
    @EnvironmentObject var server: ServerController

    @State private var tab = 0

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(settings.L("OER Download Manager Ayarları", "OER Download Manager Settings"))
                    .font(.headline)
                Spacer()
                Button {
                    settings.appLanguage = settings.isTurkish ? "en" : "tr"
                } label: {
                    Label(settings.isTurkish ? "Dil: Türkçe (EN'ye geç)" : "Language: English (Switch to TR)", systemImage: "globe")
                        .font(.system(size: 11, weight: .semibold))
                }
                .buttonStyle(.bordered)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            Divider()
            TabView(selection: $tab) {
                GeneralSettings().tabItem { Label(settings.L("Genel", "General"), systemImage: "gear") }.tag(0)
                FileTypesSettings().tabItem { Label(settings.L("Dosya Türleri", "File Types"), systemImage: "doc.badge.gearshape") }.tag(1)
                BrowserSettings().tabItem { Label(settings.L("Tarayıcı Eklentileri", "Browser Extensions"), systemImage: "puzzlepiece.extension") }.tag(2)
                VideoSettings().tabItem { Label(settings.L("Video & Instagram", "Video & Instagram"), systemImage: "film") }.tag(3)
                FeedbackSettings().tabItem { Label(settings.L("Geri Bildirim", "Feedback"), systemImage: "exclamationmark.bubble") }.tag(4)
            }
        }
        .frame(width: 620, height: 560)
        .onAppear { tab = 0 }
        .onDisappear { tab = 0 }
    }
}

// MARK: - General

struct GeneralSettings: View {
    @EnvironmentObject var settings: AppSettings
    @ObservedObject private var updater = UpdateChecker.shared
    @State private var launchAtLogin = LoginItem.isEnabled
    @State private var loginError: String?
    @State private var magnetMessage: String?
    @State private var settingMagnetHandler = false

    var body: some View {
        Form {
            Section(settings.L("Görünüm ve Renk Teması", "Appearance & Color Theme")) {
                Picker(settings.L("Görünüm Modu", "Appearance Mode"), selection: $settings.appearanceModeID) {
                    ForEach(AppAppearanceMode.allCases) { mode in
                        Text(mode.label(isTurkish: settings.isTurkish)).tag(mode.rawValue)
                    }
                }
                .pickerStyle(.segmented)

                VStack(alignment: .leading, spacing: 8) {
                    Text(settings.L("Vurgu Rengi", "Accent Color"))
                        .font(.subheadline.weight(.medium))
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 10) {
                        ForEach(AppAccentTheme.allCases) { theme in
                            let selected = settings.accentTheme == theme
                            Button {
                                withAnimation(.easeInOut(duration: 0.18)) {
                                    settings.accentThemeID = theme.rawValue
                                }
                            } label: {
                                VStack(spacing: 5) {
                                    ZStack {
                                        Circle()
                                            .fill(LinearGradient(colors: [theme.secondary, theme.primary], startPoint: .topLeading, endPoint: .bottomTrailing))
                                            .frame(width: 28, height: 28)
                                            .overlay(
                                                Circle()
                                                    .strokeBorder(selected ? Color.primary : Color.clear, lineWidth: 2.5)
                                                    .padding(-3)
                                            )
                                        if selected {
                                            Image(systemName: "checkmark")
                                                .font(.system(size: 11, weight: .bold))
                                                .foregroundStyle(.white)
                                        }
                                    }
                                    Text(theme.label(isTurkish: settings.isTurkish))
                                        .font(.caption2.weight(selected ? .semibold : .regular))
                                        .foregroundStyle(selected ? .primary : .secondary)
                                        .lineLimit(1)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 6)
                                .background(selected ? theme.primary.opacity(0.12) : Color.primary.opacity(0.03))
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.vertical, 4)
            }
            Section(settings.L("Dil / Language", "Language / Dil")) {
                Picker(settings.L("Uygulama Dili", "App Language"), selection: $settings.appLanguage) {
                    Text("Türkçe (TR)").tag("tr")
                    Text("English (EN)").tag("en")
                }
                .pickerStyle(.segmented)
            }
            Section(settings.L("İndirmeler ve Klasörleme", "Downloads & Folders")) {
                LabeledContent(settings.L("İndirme klasörü", "Download folder")) {
                    HStack {
                        Text(settings.downloadDirectory).lineLimit(1).truncationMode(.middle)
                        Spacer()
                        Button(settings.L("Göster", "Show")) { NSWorkspace.shared.open(URL(fileURLWithPath: settings.downloadDirectory)) }
                        Button(settings.L("Seç…", "Choose…")) { chooseDirectory() }
                    }
                }
                Toggle(settings.L("İndirmeleri kategori klasörlerine ayır (Arşivler, Resimler, Videolar, Müzikler, Belgeler, Uygulamalar, Instagram…)", "Organize downloads into category subfolders (Archives, Images, Videos, Music, Documents, Apps, Instagram…)"), isOn: $settings.organizeByCategory)
            }
            Section(settings.L("Magnet bağlantıları", "Magnet links")) {
                Button(settings.L("Magnet bağlantıları için OER Download Manager’ı kullan", "Use OER Download Manager for magnet links")) {
                    settingMagnetHandler = true
                    NSWorkspace.shared.setDefaultApplication(at: Bundle.main.bundleURL, toOpenURLsWithScheme: "magnet") { error in
                        DispatchQueue.main.async {
                            settingMagnetHandler = false
                            magnetMessage = error?.localizedDescription ?? settings.L("Magnet bağlantıları artık OER Download Manager ile açılıyor.", "OER Download Manager now opens magnet links.")
                        }
                    }
                }.disabled(settingMagnetHandler)
                if let magnetMessage { Text(magnetMessage).font(.caption).textSelection(.enabled) }
            }
            Section(settings.L("Bağlantılar", "Connections")) {
                Slider(value: Binding(get: { Double(settings.segmentCount) },
                                      set: { settings.segmentCount = Int($0) }), in: 1...16, step: 1) {
                    Text(settings.L("İndirme başına parça sayısı: \(settings.segmentCount)", "Connections per download: \(settings.segmentCount)"))
                }
                Text(settings.L("Her dosya bu kadar paralel bağlantıyla indirilir (4–10 önerilir).", "Each file is downloaded with up to this many parallel connections (4–10 recommended)."))
                    .font(.caption).foregroundStyle(.secondary)
                Stepper(settings.L("Eşzamanlı indirme: \(settings.maxConcurrent)", "Concurrent downloads: \(settings.maxConcurrent)"), value: $settings.maxConcurrent, in: 1...10)
                HStack {
                    Text(settings.L("Hız limiti (KB/s — 0 = sınırsız)", "Speed limit (KB/s — 0 = unlimited)"))
                    Spacer()
                    TextField("0", value: $settings.speedLimitKBps, format: .number.grouping(.never))
                        .frame(width: 90)
                }
            }
            Section(settings.L("Davranış", "Behaviour")) {
                Toggle(settings.L("Yeni indirmeleri hemen başlat", "Start new downloads immediately"), isOn: $settings.autoStart)
                Toggle(settings.L("İndirme bitince 'Dosyayı Aç / Klasörde Göster' penceresi aç", "Show 'Open File / Show in Folder' popup when a download completes"), isOn: $settings.showCompletePopup)
                Toggle(settings.L("İndirme tamamlandığında bildirim göster", "Show a notification when a download completes"), isOn: $settings.notifyOnComplete)
                Toggle(settings.L("İndirme başladığında detay penceresini aç", "Open the download window when a download starts"), isOn: $settings.showDetailOnStart)
                Toggle(settings.L("Tamamlanınca detay penceresini otomatik kapat", "Close the download window automatically when completed"), isOn: $settings.autoCloseDetail)
                Toggle(settings.L("Panodaki bağlantıları izle ve indirme sor", "Watch the clipboard for links and ask to download them"), isOn: $settings.watchClipboard)
                Text(settings.L("Yalnızca yakalanan dosya uzantılarına sahip bağlantılar sorulur. ⌘V ile ana pencereye de yapıştırabilirsiniz.", "Only links that point to a captured file type trigger the prompt. You can also paste a link into the main window with ⌘V."))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section(settings.L("Menü çubuğu", "Menu bar")) {
                Toggle(settings.L("Oturum açıldığında başlat", "Open at login"), isOn: $launchAtLogin)
                    .onChange(of: launchAtLogin) { on in toggleLogin(on) }
                if let loginError { Text(loginError).font(.caption).foregroundStyle(.red) }
                Toggle(settings.L("Ana pencereyi açmadan menü çubuğunda başlat", "Start in the menu bar without opening the main window"), isOn: $settings.startInMenuBar)
                Toggle(settings.L("Dock simgesini gizle (yalnızca üst menü çubuğunda çalış)", "Hide Dock icon (run in menu bar only)"), isOn: $settings.hideDockIcon)
                    .onChange(of: settings.hideDockIcon) { _ in AppPresence.shared.applyDockPreference() }
                Text(settings.L("Tarayıcı eklentilerinin her an indirme gönderebilmesi için uygulama menü çubuğunda çalışır. Pencereyi kapatmak uygulamayı kapatmaz; çıkmak için menü çubuğu simgesini kullanın.", "The app keeps running in the menu bar so browser extensions can hand over downloads at any time. Closing the window does not quit; use Quit from the menu bar icon."))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section(settings.L("Güncellemeler", "Updates")) {
                Toggle(settings.L("Güncellemeleri arka planda indir ve boşta kur", "Download updates in the background and install when idle (GitHub Releases)"), isOn: $settings.checkForUpdates)
                TextField(settings.L("GitHub Deposu (sahip/depo)", "GitHub Repo (owner/repo)"), text: $settings.githubUpdateRepo)
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(settings.L("Mevcut sürüm: \(UpdateChecker.currentVersion)", "Current version: \(UpdateChecker.currentVersion)"))
                        if let v = updater.latestVersion {
                            Text(settings.L("Son sürüm: \(v)", "Latest release: \(v)")).font(.caption).foregroundStyle(.secondary)
                        }
                        if let d = updater.lastCheck {
                            Text(settings.L("Son kontrol: \(d.formatted(date: .abbreviated, time: .shortened))", "Last checked: \(d.formatted(date: .abbreviated, time: .shortened))")).font(.caption).foregroundStyle(.secondary)
                        }
                        if let e = updater.lastError { Text(e).font(.caption).foregroundStyle(.red) }
                    }
                    Spacer()
                    Button(updater.checking ? settings.L("Kontrol ediliyor…", "Checking…") : settings.L("Şimdi Denetle", "Check Now")) { updater.check(interactive: true) }
                        .disabled(updater.checking)
                }
            }
        }
        .formStyle(.grouped)
    }

    private func chooseDirectory() {
        let p = NSOpenPanel()
        p.canChooseDirectories = true
        p.canChooseFiles = false
        p.canCreateDirectories = true
        p.directoryURL = URL(fileURLWithPath: settings.downloadDirectory)
        if p.runModal() == .OK, let u = p.url { settings.downloadDirectory = u.path }
    }

    private func toggleLogin(_ on: Bool) {
        do {
            try LoginItem.setEnabled(on)
            loginError = nil
        } catch {
            loginError = error.localizedDescription
            launchAtLogin = LoginItem.isEnabled
        }
    }
}

// MARK: - File types

struct FileTypesSettings: View {
    @EnvironmentObject var settings: AppSettings

    var body: some View {
        Form {
            Section(settings.L("Yakalanan dosya türleri", "Captured file types")) {
                Text(settings.L("Bu uzantılara sahip tarayıcı indirmeleri ve kopyalanan bağlantılar OER Download Manager'a aktarılır.", "Browser downloads and copied links with these extensions are handed to the app. Everything else stays in the browser."))
                    .font(.caption).foregroundStyle(.secondary)
                CaptureTypesEditor()
            }
        }
        .formStyle(.grouped)
    }
}

// MARK: - Browser extensions

struct BrowserSettings: View {
    @EnvironmentObject var settings: AppSettings
    @EnvironmentObject var server: ServerController
    @State private var safariEnabled: Bool?
    @State private var browsers = BrowserIntegration.installedBrowsers

    var body: some View {
        Form {
            Section(settings.L("Tarayıcı eklentileri", "Browser extensions")) {
                Text(settings.L("Kurulum sihirbazı yüklü tarayıcıları tek tek yapılandırır: Safari (yerleşik), Chrome/Brave/Opera (klasörden yükleme), Firefox (eklenti).", "The guided setup walks you through each installed browser one at a time: Safari (built in, just enable it), Google Chrome, Brave and Opera (loaded from a folder), Firefox (signed add-on, one click)."))
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    Button { ExtensionWizardWindow.shared.show(server: server) } label: {
                        Label(settings.L("Kurulum Sihirbazını Aç…", "Open Setup Wizard…"), systemImage: "wand.and.stars")
                    }
                    Button(settings.L("Durumu Yenile", "Refresh Status")) { refresh() }
                }
                ForEach(browsers) { b in
                    HStack(spacing: 10) {
                        if let icon = b.icon { Image(nsImage: icon).resizable().frame(width: 20, height: 20) }
                        Text(b.name)
                        Spacer()
                        statusLabel(for: b)
                    }
                }
                HStack {
                    Text(BrowserIntegration.pluginsRoot.path).font(.caption).lineLimit(1).truncationMode(.middle)
                    Spacer()
                    Button(settings.L("Eklenti Klasörünü Göster", "Show Plugin Folder")) {
                        try? FileManager.default.createDirectory(at: BrowserIntegration.pluginsRoot, withIntermediateDirectories: true)
                        BrowserIntegration.revealInFinder(BrowserIntegration.pluginsRoot)
                    }
                }
            }
            Section(settings.L("Tarayıcıya bırakılan siteler", "Sites left to the browser")) {
                Text(settings.L("Bu sitelerdeki indirmeler yakalanmaz, doğrudan tarayıcı indirir.", "Downloads from these sites are not captured; the browser downloads them itself."))
                    .font(.caption).foregroundStyle(.secondary)
                if settings.browserOnlySites.isEmpty {
                    Text(settings.L("Site yok", "No sites")).foregroundStyle(.secondary)
                }
                ForEach(settings.browserOnlySites, id: \.self) { site in
                    HStack {
                        Text(site)
                        Spacer()
                        Button(role: .destructive) { settings.setBrowserOnly(site, false) } label: {
                            Image(systemName: "minus.circle")
                        }
                        .buttonStyle(.borderless)
                        .help(settings.L("Bu siteden tekrar yakala", "Capture downloads from this site again"))
                    }
                }
            }
            Section(settings.L("Yerel köprü", "Local bridge")) {
                HStack {
                    TextField("Port", value: $settings.serverPort, format: .number.grouping(.never))
                        .frame(width: 90)
                    Circle().fill(server.running ? .green : .red).frame(width: 8, height: 8)
                    Text(server.statusText).font(.caption).foregroundStyle(.secondary)
                }
                Text(settings.L("Eklenti varsayılan olarak 48219 portunu kullanır.", "The extension uses port 48219 by default."))
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        .onAppear { refresh() }
        .onReceive(Timer.publish(every: 3, on: .main, in: .common).autoconnect()) { _ in refresh() }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in refresh() }
    }

    @ViewBuilder
    private func statusLabel(for b: BrowserIntegration.Kind) -> some View {
        let connected = server.isExtensionConnected(b.rawValue, within: 3600)
        if b == .safari {
            if safariEnabled == true {
                Label(settings.L("Etkin", "Enabled"), systemImage: "checkmark.circle.fill").foregroundStyle(.green)
            } else if safariEnabled == false {
                Label(settings.L("Etkin değil", "Not enabled"), systemImage: "circle.dashed").foregroundStyle(.secondary)
            } else {
                Text("…").foregroundStyle(.secondary)
            }
        } else if connected && server.isExtensionOutdated(b.rawValue) {
            HStack(spacing: 8) {
                Label(settings.L("Güncelleme gerekli", "Update needed"),
                      systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange)
                Button(b == .firefox ? settings.L("Firefox'a Ekle", "Add to Firefox") : settings.L("Eklentiler Sayfasını Aç", "Open Extensions Page")) {
                    if b == .firefox { BrowserIntegration.installFirefoxAddon() } else {
                        if !BrowserIntegration.filesUpToDate(for: b) { do { _ = try BrowserIntegration.prepareFiles(for: b) } catch { NSAlert(error: error).runModal(); return } }
                        BrowserIntegration.openExtensionsPage(in: b)
                    }
                }
            }
        } else if connected {
            Label(settings.L("Bağlı (\(server.extensionVersions[b.rawValue] ?? ""))", "Connected (\(server.extensionVersions[b.rawValue] ?? ""))"), systemImage: "checkmark.circle.fill").foregroundStyle(.green)
        } else if b.isChromium && BrowserIntegration.filesPrepared(for: b) && !BrowserIntegration.filesUpToDate(for: b) {
            Label(settings.L("Eski sürüm dosyaları", "Files from an older version"), systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
        } else if BrowserIntegration.filesPrepared(for: b) {
            Label(settings.L("Dosyalar hazır, bağlı değil", "Files prepared, not connected"), systemImage: "circle.dashed").foregroundStyle(.secondary)
        } else {
            Label(settings.L("Kurulu değil", "Not installed"), systemImage: "circle.dashed").foregroundStyle(.secondary)
        }
    }

    private func refresh() {
        browsers = BrowserIntegration.installedBrowsers
        Task {
            let state = await BrowserIntegration.safariExtensionEnabled()
            await MainActor.run { safariEnabled = state }
        }
    }
}

// MARK: - Video & Instagram

struct VideoSettings: View {
    @EnvironmentObject var settings: AppSettings
    @ObservedObject private var login = SiteLoginManager.shared
    @ObservedObject private var installer = ToolInstaller.shared

    var body: some View {
        Form {
            Section(settings.L("Instagram & Altyazı (gallery-dl / .SRT)", "Instagram & Subtitles (gallery-dl / .SRT)")) {
                HStack {
                    if let gdl = InstagramDownloader.locateGalleryDL() {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(installer.galleryDLVersion.map { "gallery-dl \($0)" } ?? "gallery-dl")
                            Text(gdl).font(.caption).foregroundStyle(.green).lineLimit(1).truncationMode(.middle)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(settings.L("gallery-dl kurulu değil", "gallery-dl not installed"))
                                .foregroundStyle(.orange)
                            Text(settings.L("Instagram fotoğraf, çoklu albüm, hikaye ve profil indirmek için tek tıkla kurabilirsiniz.", "Install in one click to download Instagram photos, carousels, stories & profiles."))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                    Button(installer.busy ? settings.L("Kuruluyor…", "Installing…") : (InstagramDownloader.locateGalleryDL() == nil ? settings.L("gallery-dl Kur", "Install gallery-dl") : settings.L("Güncelle", "Update"))) {
                        installer.installGalleryDL { _ in installer.refreshVersion(custom: settings.ytdlpPath) }
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(installer.busy)
                }
                if installer.busy {
                    ProgressView(value: installer.progress).progressViewStyle(.linear)
                }
                if let m = installer.message { Text(m).font(.caption).foregroundStyle(.secondary) }
                TextField(settings.L("Varsayılan Altyazı Dilleri (.srt)", "Default Subtitle Languages (.srt)"), text: $settings.subtitleLanguages)
            }
            Section(settings.L("Site Girişi (Opsiyonel — Tarayıcı çerezleri otomatik kullanılır)", "Site Login (Optional — Browser cookies are used automatically)")) {
                Text(settings.L("Tarayıcı eklentisinden başlatılan indirmeler mevcut oturumunuzu otomatik kullanır. Yalnızca doğrudan link yapıştırırken giriş gereken içerikler için burayı kullanabilirsiniz.", "Downloads started from the browser extension automatically carry your browser's cookies. Use this only when pasting private links directly into the app."))
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    if login.cookieCount > 0 {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(settings.L("Oturum açık: \(login.domains.prefix(4).joined(separator: ", "))", "Signed in: \(login.domains.prefix(4).joined(separator: ", "))"))
                            if let d = login.savedAt {
                                Text(settings.L("\(login.cookieCount) çerez kaydedildi (\(d.formatted(date: .abbreviated, time: .shortened)))", "\(login.cookieCount) cookies saved \(d.formatted(date: .abbreviated, time: .shortened))")).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        Text(settings.L("Uygulama içi oturum kapalı (tarayıcı çerezleri aktif)", "Not signed in (browser cookies active)")).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button(settings.L("YouTube Giriş…", "YouTube Login…")) { login.openLogin() }
                    Button(settings.L("Instagram Giriş…", "Instagram Login…")) {
                        if let ig = URL(string: "https://www.instagram.com/accounts/login/") { login.openLogin(url: ig) }
                    }
                    Button(settings.L("Temizle", "Clear")) { login.clear() }.disabled(login.cookieCount == 0)
                }
            }
            Section("yt-dlp, deno & ffmpeg") {
                HStack {
                    if let found = VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(installer.installedVersion.map { "yt-dlp \($0)" } ?? "yt-dlp")
                            Text(found).font(.caption).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
                        }
                    } else {
                        Text(settings.L("yt-dlp bulunamadı", "yt-dlp not found")).foregroundStyle(.red)
                    }
                    Spacer()
                    Button(installer.busy ? settings.L("Kuruluyor…", "Installing…") : (VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) == nil ? settings.L("yt-dlp Kur", "Install yt-dlp") : settings.L("yt-dlp Güncelle", "Update yt-dlp"))) {
                        installer.installOrUpdateYtDlp { _ in installer.refreshVersion(custom: settings.ytdlpPath) }
                    }
                    .disabled(installer.busy)
                }
                Toggle(settings.L("yt-dlp'yi otomatik güncel tut", "Keep yt-dlp up to date automatically"), isOn: $settings.autoUpdateYtDlp)
                HStack {
                    TextField(settings.L("Özel yt-dlp yolu (boş = yerleşik)", "Custom yt-dlp path (empty = bundled)"), text: $settings.ytdlpPath)
                    Button(settings.L("Seç…", "Choose…")) { chooseYtDlp() }
                }
                HStack {
                    if let deno = VideoDownloader.locateDeno() {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(installer.denoVersion ?? "deno")
                            Text(deno).font(.caption).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
                        }
                    } else {
                        Text(settings.L("deno kurulu değil (YouTube için gerekli)", "deno not installed (needed for YouTube)")).foregroundStyle(.orange)
                    }
                    Spacer()
                    Button(VideoDownloader.locateDeno() == nil ? settings.L("deno Kur", "Install deno") : settings.L("deno Güncelle", "Update deno")) {
                        installer.installDeno { _ in installer.refreshVersion(custom: settings.ytdlpPath) }
                    }
                    .disabled(installer.busy)
                }
                HStack {
                    if let ff = VideoDownloader.locateFfmpeg() {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(installer.ffmpegVersion ?? "ffmpeg")
                            Text(ff).font(.caption).foregroundStyle(.green).lineLimit(1).truncationMode(.middle)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(settings.L("ffmpeg kurulu değil (4K, Video Kesme ve MP3 için gerekli)", "ffmpeg not installed (needed for 4K, Trim & MP3)")).foregroundStyle(.orange)
                            Text(settings.L("Homebrew gerekmez — tek tıkla otomatik indirilir.", "No Homebrew needed — downloads automatically in one click.")).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Spacer()
                    Button(VideoDownloader.locateFfmpeg() == nil ? settings.L("ffmpeg Kur", "Install ffmpeg") : settings.L("ffmpeg Güncelle", "Update ffmpeg")) {
                        installer.installFfmpeg { _ in installer.refreshVersion(custom: settings.ytdlpPath) }
                    }
                    .disabled(installer.busy)
                }
            }
            Section(settings.L("Varsayılan video formatı", "Default format")) {
                Picker(settings.L("Kapsayıcı", "Container"), selection: $settings.videoContainer) {
                    Text(settings.L("MP4 (H.264/AAC, her yerde oynar)", "MP4 (H.264/AAC, plays everywhere)")).tag("mp4")
                    Text("MKV").tag("mkv")
                    Text("WebM").tag("webm")
                    Text(settings.L("Orijinal (dönüştürme yok)", "Original (no conversion)")).tag("original")
                }
                Picker(settings.L("Maksimum çözünürlük", "Maximum resolution"), selection: $settings.videoMaxHeight) {
                    Text(settings.L("En yüksek kalite", "Best available")).tag(0)
                    Text("2160p (4K)").tag(2160)
                    Text("1440p").tag(1440)
                    Text("1080p").tag(1080)
                    Text("720p").tag(720)
                    Text("480p").tag(480)
                    Text("360p").tag(360)
                    Divider()
                    Text(settings.L("Yalnızca ses (M4A)", "Audio only (M4A)")).tag(-1)
                    Text(settings.L("Yalnızca ses (MP3)", "Audio only (MP3)")).tag(-2)
                }
                TextField(settings.L("Özel yt-dlp -f ifadesi", "Custom yt-dlp -f expression"), text: $settings.videoFormat)
                Text(settings.L("Etkin parametreler: \(settings.ytdlpFormatArguments.joined(separator: " "))", "Effective arguments: \(settings.ytdlpFormatArguments.joined(separator: " "))"))
                    .font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
            }
        }
        .formStyle(.grouped)
        .onAppear { installer.refreshVersion(custom: settings.ytdlpPath) }
    }

    private func chooseYtDlp() {
        let p = NSOpenPanel()
        p.canChooseFiles = true
        p.canChooseDirectories = false
        p.showsHiddenFiles = true
        if p.runModal() == .OK, let u = p.url { settings.ytdlpPath = u.path }
    }
}

// MARK: - Feedback (Windows 5th Tab Parity)

struct FeedbackSettings: View {
    @EnvironmentObject var settings: AppSettings
    @State private var feedbackType = "Bug"
    @State private var subject = ""
    @State private var message = ""
    @State private var sentHint: String?

    var body: some View {
        Form {
            Section(settings.L("Geri Bildirim & Hata Raporu", "Feedback & Bug Report")) {
                Picker(settings.L("Konu Türü", "Category"), selection: $feedbackType) {
                    Text(settings.L("Hata / Çökme Raporu", "Bug / Crash Report")).tag("Bug")
                    Text(settings.L("Özellik Önerisi", "Feature Request")).tag("Feature")
                    Text(settings.L("Genel Geri Bildirim", "General Feedback")).tag("Feedback")
                }
                TextField(settings.L("Başlık", "Subject"), text: $subject, prompt: Text(settings.L("Kısa özet…", "Short summary…")))
                VStack(alignment: .leading, spacing: 6) {
                    Text(settings.L("Açıklama", "Description")).font(.caption).foregroundStyle(.secondary)
                    TextEditor(text: $message)
                        .font(.body)
                        .frame(minHeight: 130)
                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.primary.opacity(0.14), lineWidth: 1))
                }
                HStack {
                    Button {
                        submitToGitHub()
                    } label: {
                        Label(settings.L("Raporu Gönder (GitHub Issues)", "Submit Report (GitHub Issues)"), systemImage: "paperplane.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(settings.accentTheme.primary)
                    .disabled(subject.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                    Spacer()
                    if let sentHint {
                        Text(sentHint).font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            Section(settings.L("Sistem Bilgisi (Rapora otomatik eklenir)", "System Info (Automatically attached)")) {
                LabeledContent(settings.L("Sürüm", "Version"), value: "macOS v\(UpdateChecker.currentVersion)")
                LabeledContent("macOS", value: ProcessInfo.processInfo.operatingSystemVersionString)
                LabeledContent("yt-dlp", value: VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) != nil ? settings.L("Kurulu", "Installed") : settings.L("Yok", "Missing"))
                LabeledContent("ffmpeg", value: VideoDownloader.locateFfmpeg() != nil ? settings.L("Kurulu", "Installed") : settings.L("Yok", "Missing"))
                LabeledContent("gallery-dl", value: InstagramDownloader.locateGalleryDL() != nil ? settings.L("Kurulu", "Installed") : settings.L("Yok", "Missing"))
            }
        }
        .formStyle(.grouped)
    }

    private func submitToGitHub() {
        let repo = settings.githubUpdateRepo.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? "oerium/OER-Downlaod-Menager"
            : settings.githubUpdateRepo.trimmingCharacters(in: .whitespacesAndNewlines)
        let title = "[macOS v\(UpdateChecker.currentVersion)] \(feedbackType): \(subject.trimmingCharacters(in: .whitespacesAndNewlines))"
        let body = """
        \(message.trimmingCharacters(in: .whitespacesAndNewlines))

        ---
        Platform: macOS (\(ProcessInfo.processInfo.operatingSystemVersionString))
        Version: \(UpdateChecker.currentVersion)
        yt-dlp: \(VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) != nil ? "installed" : "missing")
        ffmpeg: \(VideoDownloader.locateFfmpeg() != nil ? "installed" : "missing")
        gallery-dl: \(InstagramDownloader.locateGalleryDL() != nil ? "installed" : "missing")
        """
        var comps = URLComponents(string: "https://github.com/\(repo)/issues/new")
        comps?.queryItems = [
            URLQueryItem(name: "title", value: title),
            URLQueryItem(name: "body", value: body)
        ]
        if let url = comps?.url {
            NSWorkspace.shared.open(url)
            sentHint = settings.L("GitHub Issues tarayıcıda açıldı.", "Opened GitHub Issues in browser.")
        }
    }
}
