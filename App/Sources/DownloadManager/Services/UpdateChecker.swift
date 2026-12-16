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
    static var releasesPage: URL {
        URL(string: "https://github.com/\(repo)/releases/latest") ?? URL(string: "https://github.com")!
    }

    @Published var latestVersion: String?
    @Published var checking = false
    @Published var installing = false
    @Published var lastCheck: Date?
    @Published var lastError: String?

    private var timer: Timer?
    private weak var store: DownloadStore?
    private weak var settings: AppSettings?

    static var currentVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
    }

    func start(store: DownloadStore, settings: AppSettings) {
        self.store = store
        self.settings = settings
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in self?.checkIfDue() }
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

        URLSession.shared.dataTask(with: req) { [weak self] _, resp, error in
            guard let self else { return }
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
                let zipURL = encoded.flatMap { URL(string: "https://github.com/\(Self.repo)/releases/download/\(rawTag)/\($0)") }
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
               let shaURL = URL(string: "https://github.com/\(Self.repo)/releases/download/\(rawTag)/SHA256SUMS.txt") {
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
        }.resume()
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
            guard let tmpZip, let data = try? Data(contentsOf: tmpZip) else {
                return fail(s.L("Güncelleme dosyası okunamadı.", "Could not read update archive."))
            }
            do { let expected = expectedSHA256
                let actual = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
                if actual.lowercased() != expected.lowercased() {
                    return fail(s.L("SHA-256 doğrulaması başarısız! Güvenlik nedeniyle güncelleme iptal edildi.", "SHA-256 verification failed! Update aborted."))
                }
            }

            let stageDir = FileManager.default.temporaryDirectory.appendingPathComponent("oer-dm-upd-\(UUID().uuidString)")
            do {
                try FileManager.default.createDirectory(at: stageDir, withIntermediateDirectories: true)
                var queued = false
                defer { if !queued { try? FileManager.default.removeItem(at: stageDir) } }
                let ditto = Process()
                ditto.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
                ditto.arguments = ["-x", "-k", tmpZip.path, stageDir.path]
                try ditto.run()
                ditto.waitUntilExit()
                guard ditto.terminationStatus == 0 else {
                    return fail(s.L("Güncelleme arşivi açılamadı.", "Could not extract update archive."))
                }

                let contents = try FileManager.default.contentsOfDirectory(at: stageDir, includingPropertiesForKeys: nil)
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

                guard let bundle = Bundle(url: newApp), bundle.bundleIdentifier == Bundle.main.bundleIdentifier,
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
        if store?.items.contains(where: { $0.state.isActive || $0.state == .queued }) != false ||
            ToolInstaller.shared.busy || VideoDownloader.activeConversions > 0 ||
            (!interactive && (NSApp.isActive || NSApp.modalWindow != nil)) {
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
