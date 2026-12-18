import AppKit
import CryptoKit
import Foundation

/// Rate-limit-free GitHub Releases SHA-256 verified IN-PLACE self-updater for macOS.
/// Uses https://github.com/<repo>/releases/latest redirect + SHA256SUMS.txt (zero api.github.com limit),
/// downloads the .zip, verifies SHA-256, replaces the running .app bundle atomically, and relaunches automatically.
final class UpdateChecker: ObservableObject {
    static let shared = UpdateChecker()

    static var repo: String {
        let configured = AppSettings.shared.githubUpdateRepo.trimmingCharacters(in: .whitespacesAndNewlines)
        return (configured.isEmpty || configured == "okanerdagi/oer-download-manager")
            ? "oerium/OER-Downlaod-Menager"
            : configured
    }
    /// Uçtan uca test için yalnızca yerel (127.0.0.1) yayın beslemesi kabul edilir; aksi halde GitHub.
    static var testFeed: String? {
        guard let f = ProcessInfo.processInfo.environment["OER_UPDATE_FEED"], f.hasPrefix("http://127.0.0.1:") else { return nil }
        return f.hasSuffix("/") ? String(f.dropLast()) : f
    }
    static var feedBase: String { testFeed ?? "https://github.com/\(repo)" }
    static var releasesPage: URL {
        URL(string: "\(feedBase)/releases/latest") ?? URL(string: "https://github.com")!
    }

    @Published var latestVersion: String?
    @Published var checking = false
    @Published var installing = false
    @Published var lastCheck: Date?
    @Published var lastError: String?

    private var timer: Timer?
    private var waitNoticeShown = false
    private weak var store: DownloadStore?
    private weak var settings: AppSettings?

    static var currentVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
    }

    func start(store: DownloadStore, settings: AppSettings) {
        self.store = store
        self.settings = settings
        DispatchQueue.main.asyncAfter(deadline: .now() + (Self.testFeed != nil ? 2 : 6)) { [weak self] in self?.checkIfDue() }
        timer = Timer.scheduledTimer(withTimeInterval: 4 * 3600, repeats: true) { [weak self] _ in self?.checkIfDue() }
    }

    private func checkIfDue() {
        guard let settings, settings.checkForUpdates else { return }
        check(interactive: false)
    }

    struct Release {
        let version: String
        let tag: String
        let page: URL
        let zipURL: URL?
        let zipName: String?
        let zipSHA256: String?
    }

    func check(interactive: Bool) {
        guard !checking, !installing else { return }
        checking = true
        lastError = nil

        var req = URLRequest(url: Self.releasesPage, timeoutInterval: 15)
        req.httpMethod = "HEAD"
        req.setValue("OER-Download-Manager/\(Self.currentVersion)", forHTTPHeaderField: "User-Agent")
        req.cachePolicy = .reloadIgnoringLocalCacheData

        URLSession.shared.dataTask(with: req) { [weak self] _, headResp, headError in
            guard let self else { return }
            // #14: Bazı ağlar/proxy'ler HEAD'i reddeder; yönlendirme okunamazsa GET ile yeniden denenir
            let headOK = headError == nil && (headResp?.url?.path.contains("/releases/tag/") ?? false)
            if headOK {
                self.handleLatest(resp: headResp, error: headError, interactive: interactive)
            } else {
                var getReq = URLRequest(url: Self.releasesPage, timeoutInterval: 20)
                getReq.setValue("OER-Download-Manager/\(Self.currentVersion)", forHTTPHeaderField: "User-Agent")
                getReq.cachePolicy = .reloadIgnoringLocalCacheData
                URLSession.shared.dataTask(with: getReq) { _, resp, error in
                    self.handleLatest(resp: resp, error: error, interactive: interactive)
                }.resume()
            }
        }.resume()
    }

    private func handleLatest(resp: URLResponse?, error: Error?, interactive: Bool) {
        do {
            if let error {
                DispatchQueue.main.async {
                    self.checking = false
                    self.lastError = error.localizedDescription
                    if interactive { self.showNoUpdate(error: self.lastError) }
                }
                return
            }
            guard let finalURL = resp?.url,
                  finalURL.path.contains("/releases/tag/"),
                  let rawTag = finalURL.path.components(separatedBy: "/releases/tag/").last?.trimmingCharacters(in: CharacterSet(charactersIn: "/ ")),
                  rawTag.range(of: #"^v?[0-9]+\.[0-9]+\.[0-9]+$"#, options: .regularExpression) != nil else {
                DispatchQueue.main.async {
                    self.checking = false
                    self.lastError = AppSettings.shared.L("Sürüm bilgisi alınamadı.", "Could not read release info.")
                    if interactive { self.showNoUpdate(error: self.lastError) }
                }
                return
            }

            let version = rawTag.trimmingCharacters(in: CharacterSet(charactersIn: "vV "))
            let complete: (String?, String?) -> Void = { zipName, zipSha in
                // GitHub Releases normalizes spaces in uploaded asset filenames to dots (".")
                let ghZipName = zipName?.replacingOccurrences(of: " ", with: ".")
                let encoded = ghZipName?.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed)
                let zipURL = encoded.flatMap { URL(string: "\(Self.feedBase)/releases/download/\(rawTag)/\($0)") }
                DispatchQueue.main.async {
                    self.checking = false
                    self.lastCheck = Date()
                    self.latestVersion = version
                    UserDefaults.standard.set(Date(), forKey: "lastUpdateCheck")
                    let rel = Release(version: version, tag: rawTag, page: finalURL, zipURL: zipURL, zipName: zipName, zipSHA256: zipSha)
                    if Self.isNewer(version, than: Self.currentVersion) {
                        let skipped = UserDefaults.standard.string(forKey: "skippedVersion")
                        if interactive { self.showUpdate(rel) }
                        else if self.settings?.checkForUpdates == true, skipped != version, let url = rel.zipURL {
                            self.performInPlaceUpdate(zipURL: url, expectedSHA256: rel.zipSHA256, fallbackPage: rel.page)
                        } else if rel.zipURL == nil { self.lastError = "Missing verified macOS release" }
                    } else if interactive {
                        self.showNoUpdate(error: nil)
                    }
                }
            }

            if Self.isNewer(version, than: Self.currentVersion),
               let shaURL = URL(string: "\(Self.feedBase)/releases/download/\(rawTag)/SHA256SUMS.txt") {
                URLSession.shared.dataTask(with: shaURL) { shaData, _, _ in
                    var foundZip: String? = nil
                    var foundSha: String? = nil
                    if let shaData, let text = String(data: shaData, encoding: .utf8) {
                        for line in text.split(whereSeparator: \.isNewline) {
                            let parts = line.split(separator: " ", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
                            if parts.count == 2 {
                                let fname = parts[1].replacingOccurrences(of: "*", with: "")
                                if fname.replacingOccurrences(of: " ", with: ".") == "OER.Download.Manager.\(version).zip",
                                   parts[0].count == 64, parts[0].allSatisfy({ $0.isHexDigit }) {
                                    foundSha = parts[0]
                                    foundZip = fname
                                    break
                                }
                            }
                        }
                    }
                    if let foundZip {
                        complete(foundZip, foundSha)
                        return
                    }
                    complete(nil, nil)
                }.resume()
            } else {
                complete(nil, nil)
            }
        }
    }

    static let knownBundleIDs: Set<String> = ["com.okanerdagi.oer-download-manager", "com.okanerdagi.oerdownloadmanager"]

    static func sha256(of url: URL) -> String? {
        guard let h = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? h.close() }
        var hasher = SHA256()
        while true {
            let chunk = h.readData(ofLength: 4 * 1024 * 1024)
            if chunk.isEmpty { break }
            hasher.update(data: chunk)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    static func run(_ path: String, _ args: [String]) -> (status: Int32, out: String) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: path)
        p.arguments = args
        let pipe = Pipe()
        p.standardOutput = pipe
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return (-1, "") }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return (p.terminationStatus, String(data: data, encoding: .utf8) ?? "")
    }

    static func isNewer(_ a: String, than b: String) -> Bool {
        let pa = a.split(separator: ".").map { Int($0.prefix { $0.isNumber }) ?? 0 }
        let pb = b.split(separator: ".").map { Int($0.prefix { $0.isNumber }) ?? 0 }
        for i in 0..<max(pa.count, pb.count) {
            let x = i < pa.count ? pa[i] : 0, y = i < pb.count ? pb[i] : 0
            if x != y { return x > y }
        }
        return false
    }

    private func showUpdate(_ r: Release) {
        let s = AppSettings.shared
        let alert = NSAlert()
        alert.messageText = s.L("OER Download Manager v\(r.version) hazır", "OER Download Manager v\(r.version) is available")
        alert.informativeText = s.L(
            "Mevcut sürüm: v\(Self.currentVersion).\n\n\"Şimdi Güncelle\"ye tıkladığınızda uygulama arka planda yeni sürümü indirir, SHA-256 ile doğrular, kendini otomatik günceller ve yeniden başlar.",
            "Current version: v\(Self.currentVersion).\n\nClick \"Update Now\" to download, SHA-256 verify, replace this app automatically, and relaunch."
        )
        alert.addButton(withTitle: r.zipURL != nil ? s.L("Şimdi Güncelle ve Yeniden Başlat", "Update Now & Relaunch") : s.L("Sürüm Sayfasını Aç", "Open Release Page"))
        alert.addButton(withTitle: s.L("Sonra", "Later"))
        alert.addButton(withTitle: s.L("Bu Sürümü Atla", "Skip This Version"))
        NSApp.activate(ignoringOtherApps: true)
        switch alert.runModal() {
        case .alertFirstButtonReturn:
            if let zipURL = r.zipURL {
                performInPlaceUpdate(zipURL: zipURL, expectedSHA256: r.zipSHA256, fallbackPage: r.page, interactive: true)
            } else {
                NSWorkspace.shared.open(r.page)
            }
        case .alertThirdButtonReturn:
            UserDefaults.standard.set(r.version, forKey: "skippedVersion")
        default:
            break
        }
    }

    private func performInPlaceUpdate(zipURL: URL, expectedSHA256: String?, fallbackPage: URL, interactive: Bool = false) {
        guard !installing, let expectedSHA256 else { return }
        installing = true
        let s = AppSettings.shared

        URLSession.shared.downloadTask(with: zipURL) { [weak self] tmpZip, resp, err in
            guard let self else { return }
            let fail: (String) -> Void = { msg in
                DispatchQueue.main.async {
                    self.installing = false
                    self.lastError = msg
                    if interactive {
                        self.showNoUpdate(error: msg)
                    }
                }
            }
            if let err { return fail(err.localizedDescription) }
            if let http = resp as? HTTPURLResponse, http.statusCode >= 400 {
                return fail("HTTP \(http.statusCode) (\(zipURL.lastPathComponent))")
            }
            guard let tmpZip else {
                return fail(s.L("Güncelleme dosyası okunamadı.", "Could not read update archive."))
            }
            // Akış halinde SHA-256 (büyük arşivde bellek şişmez)
            guard let actual = Self.sha256(of: tmpZip), actual.lowercased() == expectedSHA256.lowercased() else {
                return fail(s.L("SHA-256 doğrulaması başarısız! Güvenlik nedeniyle güncelleme iptal edildi.", "SHA-256 verification failed! Update aborted."))
            }

            // #2: Hazırlık klasörü uygulamayla AYNI diskte açılır; RENAME_SWAP farklı disklerde EXDEV vermez
            let fmgr = FileManager.default
            let baseStage = (try? fmgr.url(for: .itemReplacementDirectory, in: .userDomainMask,
                                           appropriateFor: Bundle.main.bundleURL, create: true)) ?? fmgr.temporaryDirectory
            let stageDir = baseStage.appendingPathComponent("oer-dm-upd-\(UUID().uuidString)")
            do {
                try fmgr.createDirectory(at: stageDir, withIntermediateDirectories: true)
                var queued = false
                defer { if !queued { try? fmgr.removeItem(at: stageDir) } }

                // Zip-Slip: tüm girdiler tek bir .app altında ve göreli olmalı
                let listing = Self.run("/usr/bin/zipinfo", ["-1", tmpZip.path])
                let entries = listing.out.split(whereSeparator: \.isNewline).map(String.init).filter { !$0.hasPrefix("__MACOSX/") }
                guard listing.status == 0, let top = entries.first?.split(separator: "/").first.map(String.init), top.hasSuffix(".app"),
                      entries.allSatisfy({ !$0.hasPrefix("/") && !$0.split(separator: "/").contains("..") && ($0 == top || $0.hasPrefix(top + "/")) }) else {
                    return fail(s.L("Güncelleme arşivi güvenlik denetiminden geçemedi.", "Update archive failed the safety check."))
                }

                let ditto = Process()
                ditto.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
                ditto.arguments = ["-x", "-k", tmpZip.path, stageDir.path]
                try ditto.run()
                ditto.waitUntilExit()
                guard ditto.terminationStatus == 0 else {
                    return fail(s.L("Güncelleme arşivi açılamadı.", "Could not extract update archive."))
                }

                let contents = try fmgr.contentsOfDirectory(at: stageDir, includingPropertiesForKeys: nil)
                guard let newApp = contents.first(where: { $0.pathExtension == "app" }) else {
                    return fail(s.L("Arşiv içinde .app paketi bulunamadı.", "No .app bundle found in archive."))
                }

                // Verify app bundle code signature before replacing
                let verify = Process()
                verify.executableURL = URL(fileURLWithPath: "/usr/bin/codesign")
                verify.arguments = ["--verify", "--deep", "--strict", newApp.path]
                try verify.run()
                verify.waitUntilExit()
                guard verify.terminationStatus == 0 else {
                    return fail(s.L("Güncelleme paketi imza doğrulamasından geçemedi.", "Update bundle failed signature verification."))
                }

                // #3: Xcode ve CI derlemeleri arasındaki eski kimlik farkı güncellemeyi engellemez (iki bilinen kimlik)
                guard let bundle = Bundle(url: newApp), let newID = bundle.bundleIdentifier,
                      newID == Bundle.main.bundleIdentifier || (Self.knownBundleIDs.contains(newID) && Self.knownBundleIDs.contains(Bundle.main.bundleIdentifier ?? "")),
                      let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
                      zipURL.lastPathComponent == "OER.Download.Manager.\(version).zip",
                      Self.isNewer(version, than: Self.currentVersion) else { return fail("Invalid update identity") }
                queued = true
                DispatchQueue.main.async {
                    self.applyWhenIdle(newApp, stage: stageDir, interactive: interactive)
                }
            } catch {
                fail(error.localizedDescription)
            }
        }.resume()
    }

    private func applyWhenIdle(_ staged: URL, stage: URL, interactive: Bool) {
        let fm = FileManager.default
        if !interactive && settings?.checkForUpdates != true {
            installing = false
            try? fm.removeItem(at: stage)
            return
        }
        let busyWithWork = store?.items.contains(where: { $0.state.isActive || $0.state == .queued }) != false ||
            ToolInstaller.shared.busy || VideoDownloader.activeConversions > 0
        // #14: Elle "Şimdi Güncelle" denildiğinde iş sürüyorsa kullanıcı bir kez bilgilendirilir (sessiz 30 sn döngüsü yok)
        if interactive && busyWithWork && !waitNoticeShown {
            waitNoticeShown = true
            let s = AppSettings.shared
            let alert = NSAlert()
            alert.messageText = s.L("Güncelleme hazır", "Update ready")
            alert.informativeText = s.L("Süren indirme/dönüştürme işleri bitince yeni sürüm otomatik kurulacak ve uygulama yeniden açılacak.",
                                        "The new version will install automatically and relaunch as soon as the running downloads/conversions finish.")
            alert.addButton(withTitle: s.L("Tamam", "OK"))
            alert.runModal()
        }
        if busyWithWork || (!interactive && (NSApp.isActive || NSApp.modalWindow != nil)) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 30) {
                self.applyWhenIdle(staged, stage: stage, interactive: interactive)
            }
            return
        }
        do { try store?.flushForUpdate() }
        catch {
            lastError = error.localizedDescription
            installing = false
            try? fm.removeItem(at: stage)
            return
        }
        let current = Bundle.main.bundleURL
        // Atomic exchange on the same volume. No deletion or privilege escalation.
        guard renamex_np(staged.path, current.path, UInt32(RENAME_SWAP)) == 0 else {
            lastError = "Uygulama değiştirilemedi. Yazma iznini ve disk konumunu kontrol edin."
            installing = false
            try? fm.removeItem(at: stage)
            if interactive { showNoUpdate(error: lastError) }
            return
        }
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        config.activates = interactive
        if !interactive { config.arguments = ["--oer-updated"] }
        AppCore.shared.server.stopForUpdate()
        NSWorkspace.shared.openApplication(at: current, configuration: config) { app, error in
            DispatchQueue.main.async {
                if app != nil && error == nil {
                    try? fm.removeItem(at: stage)
                    NSApp.terminate(nil)
                } else {
                    if renamex_np(staged.path, current.path, UInt32(RENAME_SWAP)) == 0 {
                        try? fm.removeItem(at: stage)
                    }
                    AppCore.shared.server.start()
                    self.lastError = error?.localizedDescription ?? "Update launch failed"
                    self.installing = false
                }
            }
        }
    }

    private func showNoUpdate(error: String?) {
        let s = AppSettings.shared
        let alert = NSAlert()
        if let error {
            alert.messageText = s.L("Güncelleme kontrol edilemedi", "Could not check for updates")
            alert.informativeText = error
        } else {
            alert.messageText = s.L("Uygulamanız güncel", "You're up to date")
            alert.informativeText = s.L(
                "OER Download Manager v\(Self.currentVersion) en güncel sürümdür.",
                "OER Download Manager v\(Self.currentVersion) is the latest version."
            )
        }
        alert.addButton(withTitle: s.L("Tamam", "OK"))
        NSApp.activate(ignoringOtherApps: true)
        alert.runModal()
    }
}
