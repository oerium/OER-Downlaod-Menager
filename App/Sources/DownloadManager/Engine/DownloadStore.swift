import Foundation
import Combine
import AppKit
import UniformTypeIdentifiers
import UserNotifications

struct NewDownloadRequest {
    var url: URL
    var fileName: String?
    var referer: String?
    var userAgent: String?
    var cookieHeader: String?
    var cookies: [[String: Any]]?
    var kind: DownloadKind = .file
    var extraHeaders: [String: String] = [:]
    var segments: Int? = nil
    var sourceBrowser: String? = nil
    var mediaOptions: MediaDownloadOptions? = nil

    init(url: URL) { self.url = url }
}

/// Tüm indirmelerin durumu, kuyruk ve kalıcılık. Yalnızca ana iş parçacığında kullanılır.
final class DownloadStore: ObservableObject {
    @Published private(set) var items: [DownloadItem] = []

    let settings: AppSettings
    private var downloaders: [UUID: SegmentedDownloader] = [:]
    private var torrentProcesses: [UUID: Process] = [:]
    private var videoProcesses: [UUID: Process] = [:]
    /// yt-dlp downloads several files (video, audio): bytes completed in earlier phases + approx total.
    private var videoPhase: [UUID: (base: Int64, lastDownloaded: Int64, approxTotal: Int64)] = [:]
    /// Tracks reported vcodec/acodec from OERFMT so MP4 files with VP9/AV1/Opus are auto-converted for QuickLook/QuickTime.
    private var videoCodecs: [UUID: (vcodec: String, acodec: String)] = [:]
    /// YouTube downloads waiting for the deno install prompt / install to finish.
    private var denoWaiters: [UUID] = []
    private var denoPrompting = false
    private var denoDeclinedThisLaunch = false
    /// Torrents waiting for aria2c to be installed.
    private var aria2Waiters: [UUID] = []
    private var aria2Prompting = false
    /// Instagram photo/carousel/story/profile downloads waiting for gallery-dl to be installed.
    private var galleryDLWaiters: [UUID] = []
    private var galleryDLPrompting = false
    /// Video downloads that are retried without cookies after YouTube rejected the signed-in client.
    private var instagramFallbacks: Set<UUID> = []
    private var cookielessVideos: Set<UUID> = []
    /// Video trim downloads that failed with --force-keyframes-at-cuts and are retried without it.
    private var noKeyframeTrimVideos: Set<UUID> = []
    private var ipv4RetriedVideos: Set<UUID> = []
    /// Failed downloads waiting for the "download in the browser instead?" prompt.
    private var handOffQueue: [UUID] = []
    private var handOffPrompting = false
    /// Hosts the extensions must leave to the browser for a short while (a download handed back to the browser).
    private var browserBypass: [String: Date] = [:]
    private var samples: [UUID: (bytes: Int64, time: Date)] = [:]
    private var timer: Timer?
    private var saveWork: DispatchWorkItem?
    private var tickCount = 0
    private let supportDir: URL
    private let storeURL: URL

    init(settings: AppSettings, supportDirectory: URL? = nil) {
        self.settings = settings
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        #if MAC25_ISOLATED
        let defaultSupport = base.appendingPathComponent("OER Download Manager Mac25", isDirectory: true)
        #else
        let defaultSupport = base.appendingPathComponent("OER Download Manager", isDirectory: true)
        #endif
        supportDir = supportDirectory ?? defaultSupport
        try? FileManager.default.createDirectory(at: supportDir, withIntermediateDirectories: true)
        storeURL = supportDir.appendingPathComponent("downloads.json")
        load()
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.tick() }
    }

    // MARK: - Sorgular

    /// Final folder for an item: base folder, plus a category subfolder when enabled.
    func destinationDirectory(for item: DownloadItem) -> URL {
        if item.kind == .torrent { return TorrentDownloader.directory(for: item) }
        if item.kind == .instagram { return item.directory.appendingPathComponent("Instagram", isDirectory: true) }
        guard settings.organizeByCategory else { return item.directory }
        if item.kind == .video, let opts = item.mediaOptions {
            if opts.subtitlesOnly { return item.directory.appendingPathComponent(FileCategory.document.folderName, isDirectory: true) }
            if opts.thumbnailOnly { return item.directory.appendingPathComponent(FileCategory.image.folderName, isDirectory: true) }
            if let af = opts.audioFormat, !af.isEmpty { return item.directory.appendingPathComponent(FileCategory.music.folderName, isDirectory: true) }
        }
        return item.directory.appendingPathComponent(item.category.folderName, isDirectory: true)
    }

    /// Changes where a download that has not started yet is saved.
    func setDirectory(_ id: UUID, _ dir: URL) {
        // A torrent keeps its fetched metadata in its folder, so its folder can't move.
        guard let i = index(of: id), items[i].state == .queued, items[i].receivedBytes == 0,
              items[i].kind != .torrent else { return }
        items[i].directory = dir
        scheduleSave()
    }

    func destinationURL(for item: DownloadItem) -> URL {
        destinationDirectory(for: item).appendingPathComponent(item.fileName)
    }

    var activeCount: Int { items.filter { $0.state.isActive }.count }
    /// Byte-weighted progress of active downloads with a known size (nil when nothing measurable is running).
    var overallProgress: Double? {
        let measurable = items.filter { $0.state.isActive && $0.totalBytes > 0 }
        guard !measurable.isEmpty else { return nil }
        let total = measurable.reduce(0.0) { $0 + Double($1.totalBytes) }
        let received = measurable.reduce(0.0) { $0 + Double(min($1.receivedBytes, $1.totalBytes)) }
        return total > 0 ? received / total : nil
    }

    /// Touches the download folder so macOS asks for Downloads-folder access now (first run / setup),
    /// not in the middle of the first download — where the system prompt pushed the download window behind the browser.
    func prepareDownloadFolder() {
        let dir = URL(fileURLWithPath: settings.downloadDirectory)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        for cat in FileCategory.allCases {
            try? FileManager.default.createDirectory(at: dir.appendingPathComponent(cat.folderName, isDirectory: true), withIntermediateDirectories: true)
        }
        try? FileManager.default.createDirectory(at: dir.appendingPathComponent("Instagram", isDirectory: true), withIntermediateDirectories: true)
        _ = try? FileManager.default.contentsOfDirectory(atPath: dir.path)
    }
    var totalSpeed: Double { items.filter { $0.state == .downloading }.reduce(0) { $0 + $1.speed } }

    private func index(of id: UUID) -> Int? { items.firstIndex { $0.id == id } }

    private func update(_ id: UUID, _ mutate: (inout DownloadItem) -> Void) {
        guard let i = index(of: id) else { return }
        var item = items[i]
        mutate(&item)
        items[i] = item
    }

    private func existingDownload(_ req: NewDownloadRequest) -> DownloadItem? {
        let options = req.mediaOptions ?? MediaDownloadOptions()
        func key(_ url: URL) -> String {
            guard req.kind == .video, !options.downloadPlaylist else { return url.absoluteString }
            let host = url.host?.lowercased() ?? ""
            let parts = url.pathComponents.dropFirst()
            var video: String?
            if host == "youtu.be" { video = parts.first }
            if ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].contains(host) {
                if url.path == "/watch" {
                    video = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "v" }?.value
                } else if ["shorts", "embed", "live"].contains(parts.first ?? "") {
                    video = parts.dropFirst().first
                }
            }
            if let id = video, id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil {
                return "youtube:" + id
            }
            return url.absoluteString
        }
        let wanted = key(req.url)
        return items.first { item in
            guard item.kind == req.kind, (item.mediaOptions ?? MediaDownloadOptions()) == options,
                  key(item.url) == wanted else { return false }
            if item.state == .completed {
                return FileManager.default.fileExists(atPath: item.finalPath ?? item.destinationURL.path)
            }
            return item.state.isActive || item.state == .queued || item.state == .paused
        }
    }

    // MARK: - Ekleme

    @discardableResult
    func add(_ req: NewDownloadRequest) -> DownloadItem {
        var req = req
        if req.url.scheme?.lowercased() == "magnet" { req.kind = .torrent }
        else if InstagramDownloader.isGallerySite(req.url) && req.kind != .video { req.kind = .instagram }
        if let prior = existingDownload(req) {
            DetailWindowManager.shared.show(id: prior.id, store: self)
            return prior
        }
        var headers = req.extraHeaders
        if let r = req.referer, !r.isEmpty { headers["Referer"] = r }
        if let ua = req.userAgent, !ua.isEmpty { headers["User-Agent"] = ua }
        if let c = req.cookieHeader, !c.isEmpty { headers["Cookie"] = c }
        if headers["User-Agent"] == nil { headers["User-Agent"] = Self.defaultUserAgent }

        var name = req.fileName.flatMap { $0.isEmpty ? nil : $0 } ?? Self.fileName(from: req.url)
        if req.kind == .video { name = req.url.host ?? "video" }
        if req.kind == .instagram {
            if let user = InstagramDownloader.extractUsername(from: req.url) { name = "Instagram @\(user)" }
            else { name = "Instagram" }
        }
        if req.kind == .torrent { name = TorrentDownloader.name(for: req.url) }
        name = Self.sanitize(name)

        var item = DownloadItem(url: req.url, fileName: name,
                                directory: URL(fileURLWithPath: settings.downloadDirectory),
                                kind: req.kind)
        item.headers = headers
        item.requestedSegments = req.segments ?? 0
        item.sourceBrowser = req.sourceBrowser
        item.mediaOptions = req.mediaOptions
        if (req.kind == .video || req.kind == .instagram), let cookies = req.cookies, !cookies.isEmpty {
            item.cookieFile = writeCookieFile(cookies, id: item.id)
        }
        try? FileManager.default.createDirectory(at: item.directory, withIntermediateDirectories: true)
        items.insert(item, at: 0)
        scheduleSave()
        if settings.autoStart { pumpQueue() }
        if settings.showDetailOnStart { DetailWindowManager.shared.show(id: item.id, store: self) }
        return item
    }

    @discardableResult
    func importTorrent(_ source: URL) throws -> DownloadItem {
        let data = try TorrentDownloader.metadataData(at: source)
        let files = try TorrentDownloader.files(in: data)
        var item = DownloadItem(url: source, fileName: Self.sanitize(files[0].path.components(separatedBy: "/")[0]),
                                directory: URL(fileURLWithPath: settings.downloadDirectory), kind: .torrent)
        item.torrentFiles = files
        item.state = .paused
        let directory = TorrentDownloader.metadataDirectory(for: item)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try data.write(to: directory.appendingPathComponent("import.torrent"), options: .atomic)
        } catch {
            try? FileManager.default.removeItem(at: TorrentDownloader.directory(for: item))
            throw error
        }
        items.insert(item, at: 0)
        scheduleSave()
        DetailWindowManager.shared.show(id: item.id, store: self)
        return item
    }

    func addURLs(_ text: String, kind: DownloadKind, segments: Int? = nil) {
        for line in text.split(whereSeparator: \.isNewline) {
            let s = line.trimmingCharacters(in: .whitespaces)
            guard let url = URL(string: s), TorrentDownloader.accepts(url) else { continue }
            var r = NewDownloadRequest(url: url)
            r.kind = kind
            r.segments = segments
            add(r)
        }
    }

    // MARK: - Kuyruk

    func pumpQueue() {
        var slots = max(0, settings.maxConcurrent - activeCount)
        for item in items.reversed() where item.state == .queued && torrentProcesses[item.id] == nil && slots > 0 {
            startItem(item.id)
            slots = max(0, settings.maxConcurrent - activeCount)
        }
    }

    private func startItem(_ id: UUID) {
        guard let i = index(of: id) else { return }
        let item = items[i]
        guard torrentProcesses[id] == nil else { return }
        if item.kind == .torrent { startTorrent(item) }
        else if item.kind == .instagram { startInstagram(item) }
        else if item.kind == .video { startVideo(item) } else { startFile(item) }
    }

    private func startTorrent(_ item: DownloadItem) {
        let id = item.id
        if item.url.isFileURL {
            do {
                let metadata = try TorrentDownloader.metadataFile(in: TorrentDownloader.metadataDirectory(for: item))
                let files = try TorrentDownloader.files(in: TorrentDownloader.metadataData(at: metadata))
                guard files == item.torrentFiles else {
                    throw DownloadFailure(message: String(localized: "Invalid or unsupported torrent metadata."))
                }
            } catch {
                update(id) { $0.state = .failed; $0.errorMessage = error.localizedDescription }
                scheduleSave()
                DispatchQueue.main.async { [weak self] in self?.pumpQueue() }
                return
            }
        }
        if item.torrentFiles != nil && item.selectedTorrentFiles == nil {
            update(id) { $0.state = .paused }
            DetailWindowManager.shared.show(id: id, store: self)
            return
        }
        if TorrentDownloader.locate() == nil {
            update(id) { $0.state = .downloading; $0.errorMessage = nil; $0.speed = 0; $0.stage = String(localized: "Waiting for aria2…") }
            if !aria2Waiters.contains(id) { aria2Waiters.append(id) }
            if !aria2Prompting {
                aria2Prompting = true
                DispatchQueue.main.async { [weak self] in self?.promptForAria2() }
            }
            return
        }
        let metadataFile = try? TorrentDownloader.metadataFile(in: TorrentDownloader.metadataDirectory(for: item))
        let metadataOnly = metadataFile == nil || item.torrentFiles == nil
        update(id) {
            $0.state = .probing; $0.errorMessage = nil; $0.speed = 0; $0.log = ""
            $0.stage = metadataOnly ? String(localized: "Fetching torrent file list…") : ""
        }
        do {
            guard item.url.isFileURL || TorrentDownloader.isMagnet(item.url) else {
                throw DownloadFailure(message: String(localized: "Invalid BitTorrent v1 magnet link."))
            }
            guard let executable = TorrentDownloader.locate() else {
                throw DownloadFailure(message: String(localized: "aria2c is required for torrents. Install it with Homebrew: brew install aria2, then resume this download."))
            }
            torrentProcesses[id] = try TorrentDownloader.launch(
                executable: executable, url: metadataOnly ? item.url : metadataFile!,
                directory: metadataOnly ? TorrentDownloader.metadataDirectory(for: item) : TorrentDownloader.directory(for: item),
                metadataOnly: metadataOnly, selectedFiles: metadataOnly ? nil : item.selectedTorrentFiles,
                onLine: { [weak self] line in
                    guard let self else { return }
                    self.update(id) {
                        $0.log = String(($0.log + line + "\n").suffix(6000))
                        guard !metadataOnly, $0.state.isActive, let p = TorrentDownloader.progress(in: line) else { return }
                        $0.state = .downloading
                        $0.receivedBytes = p.received
                        $0.totalBytes = p.total
                        $0.speed = p.speed
                    }
                },
                onFinish: { [weak self] status in self?.finishTorrent(id, status: status, metadataOnly: metadataOnly) })
        } catch {
            update(id) { $0.state = .failed; $0.errorMessage = error.localizedDescription }
            DispatchQueue.main.async { [weak self] in self?.pumpQueue() }
        }
        scheduleSave()
    }

    /// aria2c downloads torrents. It isn't bundled, so offer to install it with Homebrew.
    private func promptForAria2() {
        let brew = ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"].first { FileManager.default.isExecutableFile(atPath: $0) }
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.icon = NSApp.applicationIconImage
        alert.messageText = String(localized: "Install aria2 for torrent downloads?")
        if brew != nil {
            alert.informativeText = String(localized: "OER Download Manager uses aria2, an open-source download tool, for magnet links and .torrent files. It can install aria2 now with Homebrew (brew install aria2); this takes a minute or two.")
            alert.addButton(withTitle: String(localized: "Install aria2"))
        } else {
            alert.informativeText = String(localized: "OER Download Manager uses aria2, an open-source download tool, for magnet links and .torrent files. Install Homebrew from brew.sh, run “brew install aria2” in Terminal, then resume the download.")
            alert.addButton(withTitle: String(localized: "Open brew.sh"))
        }
        alert.addButton(withTitle: String(localized: "Not Now")).keyEquivalent = "\u{1b}"
        alert.window.level = .floating
        NSApp.activate(ignoringOtherApps: true)
        let response = alert.runModal()
        guard response == .alertFirstButtonReturn, let brew else {
            if response == .alertFirstButtonReturn, let url = URL(string: "https://brew.sh") { NSWorkspace.shared.open(url) }
            failAria2Waiters(String(localized: "aria2c is required for torrents. Install it with Homebrew: brew install aria2, then resume this download."))
            return
        }
        for id in aria2Waiters { update(id) { $0.stage = String(localized: "Installing aria2…") } }
        DispatchQueue.global().async { [weak self] in
            let p = Process()
            p.executableURL = URL(fileURLWithPath: brew)
            p.arguments = ["install", "aria2"]
            var env = ProcessInfo.processInfo.environment
            env["HOMEBREW_NO_AUTO_UPDATE"] = "1"
            env["HOMEBREW_NO_INSTALL_CLEANUP"] = "1"
            env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
            p.environment = env
            let out = Pipe()
            p.standardOutput = out
            p.standardError = out
            p.standardInput = FileHandle.nullDevice
            var log = ""
            if (try? p.run()) != nil {
                log = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
                p.waitUntilExit()
            }
            DispatchQueue.main.async {
                guard let self else { return }
                if TorrentDownloader.locate() != nil {
                    self.resumeAria2Waiters()
                } else {
                    let tail = String(log.suffix(1500))
                    for id in self.aria2Waiters { self.update(id) { $0.log += tail + "\n" } }
                    self.failAria2Waiters(String(localized: "aria2 could not be installed. See the download log, or run “brew install aria2” in Terminal and resume this download."))
                }
            }
        }
    }

    private func resumeAria2Waiters() {
        aria2Prompting = false
        let waiting = aria2Waiters
        aria2Waiters = []
        for id in waiting {
            guard let item = items.first(where: { $0.id == id }), item.state == .downloading else { continue }
            startTorrent(item)
        }
    }

    private func failAria2Waiters(_ message: String) {
        aria2Prompting = false
        let waiting = aria2Waiters
        aria2Waiters = []
        for id in waiting where items.first(where: { $0.id == id })?.state == .downloading {
            update(id) { $0.state = .failed; $0.errorMessage = message; $0.stage = "" }
        }
        scheduleSave()
        pumpQueue()
    }

    func selectTorrentFiles(_ id: UUID, indices: Set<Int>) {
        guard let item = items.first(where: { $0.id == id }), item.kind == .torrent,
              let files = item.torrentFiles, !indices.isEmpty,
              indices.isSubset(of: Set(files.map(\.id))), torrentProcesses[id] == nil,
              item.selectedTorrentFiles == nil else { return }
        update(id) {
            $0.selectedTorrentFiles = indices.sorted()
            $0.totalBytes = files.filter { indices.contains($0.id) }.reduce(0) { $0 + $1.length }
            $0.receivedBytes = 0
            $0.state = .queued
            $0.stage = ""
        }
        scheduleSave()
        pumpQueue()
    }

    private func finishTorrent(_ id: UUID, status: Int32, metadataOnly: Bool) {
        torrentProcesses[id] = nil
        defer { scheduleSave(); pumpQueue() }
        guard let i = index(of: id), items[i].state.isActive else { return }
        var item = items[i]
        item.speed = 0
        if status == 0 && metadataOnly {
            do {
                let metadata = try TorrentDownloader.metadataFile(in: TorrentDownloader.metadataDirectory(for: item))
                let files = try TorrentDownloader.files(in: TorrentDownloader.metadataData(at: metadata))
                if item.torrentFiles != files { item.selectedTorrentFiles = nil }
                item.torrentFiles = files
                item.state = item.selectedTorrentFiles == nil ? .paused : .queued
                item.stage = ""
                items[i] = item
                if item.selectedTorrentFiles == nil { DetailWindowManager.shared.show(id: id, store: self) }
            } catch {
                item.state = .failed
                item.errorMessage = error.localizedDescription
                items[i] = item
            }
            return
        }
        if status == 0 {
            let directory = TorrentDownloader.directory(for: item)
            // Quarantine every payload file, including files in multi-file torrents.
            if let files = FileManager.default.enumerator(at: directory, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey]) {
                for case let file as URL in files {
                    if file.lastPathComponent == ".metadata" { files.skipDescendants(); continue }
                    let values = try? file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
                    if values?.isRegularFile == true, values?.isSymbolicLink != true {
                        Self.applyQuarantine(to: file, source: item.url)
                    }
                }
            }
            item.finalPath = directory.path
            item.state = .completed
            item.completedAt = Date()
            if item.totalBytes > 0 { item.receivedBytes = item.totalBytes }
            items[i] = item
            notifyCompleted(item)
            DetailWindowManager.shared.didComplete(id: id, autoClose: settings.autoCloseDetail)
        } else {
            item.state = .failed
            item.errorMessage = String(localized: "aria2c exited with code \(status). See the download log for details.")
            items[i] = item
        }
    }

    private func startFile(_ item: DownloadItem) {
        let resumable = item.supportsRanges && item.totalBytes > 0 && !item.segments.isEmpty
            && FileManager.default.fileExists(atPath: item.partURL.path)
        var cfg = SegmentedDownloader.Configuration(
            url: item.url, headers: item.headers, partURL: item.partURL,
            segmentCount: item.requestedSegments > 0 ? item.requestedSegments : settings.segmentCount)
        if resumable {
            cfg.resumeSegments = item.segments
            cfg.resumeTotal = item.totalBytes
        }
        let dl = SegmentedDownloader(configuration: cfg)
        let id = item.id
        dl.onProbe = { [weak self, weak dl] probe in
            DispatchQueue.main.async {
                guard let self, self.downloaders[id] === dl else { return }
                self.handleProbe(id: id, probe)
            }
        }
        dl.onProgress = { [weak self, weak dl] received, segs in
            DispatchQueue.main.async {
                guard let self, self.downloaders[id] === dl else { return }
                self.update(id) {
                    $0.receivedBytes = received
                    $0.segments = segs
                    if $0.state == .probing { $0.state = .downloading }
                }
            }
        }
        dl.onFinish = { [weak self, weak dl] result in
            DispatchQueue.main.async {
                guard let self, self.downloaders[id] === dl else { return }
                self.handleFinish(id: id, result)
            }
        }
        downloaders[id] = dl
        update(id) {
            $0.state = resumable ? .downloading : .probing
            $0.errorMessage = nil
            $0.speed = 0
            if !resumable { $0.receivedBytes = 0; $0.segments = [] }
        }
        dl.start()
    }

    private func handleProbe(id: UUID, _ p: ProbeResult) {
        update(id) { item in
            item.totalBytes = p.totalBytes
            item.supportsRanges = p.supportsRanges
            item.state = .downloading
            if let n = p.suggestedFileName, !n.isEmpty {
                item.fileName = Self.sanitize(n)
            } else if let final = p.finalURL, item.fileName == Self.sanitize(Self.fileName(from: item.url)), final != item.url {
                let candidate = Self.fileName(from: final)
                if !(candidate as NSString).pathExtension.isEmpty { item.fileName = Self.sanitize(candidate) }
            }
            if (item.fileName as NSString).pathExtension.isEmpty,
               let ct = p.contentType, let ext = UTType(mimeType: ct)?.preferredFilenameExtension, ext != "bin" {
                item.fileName += "." + ext
            }
        }
    }

    private func handleFinish(id: UUID, _ result: Result<Void, Error>) {
        downloaders[id] = nil
        switch result {
        case .success:
            guard let i = index(of: id) else { return }
            var item = items[i]
            let destDir = destinationDirectory(for: item)
            let dest = Self.uniqueDestination(for: destDir.appendingPathComponent(item.fileName))
            do {
                try FileManager.default.createDirectory(at: destDir, withIntermediateDirectories: true)
                try FileManager.default.moveItem(at: item.partURL, to: dest)
                Self.applyQuarantine(to: dest, source: item.url)
                item.fileName = dest.lastPathComponent
                item.finalPath = dest.path
                item.state = .completed
                item.completedAt = Date()
                item.speed = 0
                if item.totalBytes <= 0 { item.totalBytes = item.receivedBytes }
                items[i] = item
                notifyCompleted(item)
                DetailWindowManager.shared.didComplete(id: id, autoClose: settings.autoCloseDetail)
            } catch {
                item.state = .failed
                item.errorMessage = error.localizedDescription
                items[i] = item
            }
        case .failure(let e):
            if let h = e as? HTTPStatusError { update(id) { $0.lastHTTPStatus = h.status } }
            guard let item = items.first(where: { $0.id == id }), item.state != .paused, item.state != .cancelled else { break }
            update(id) {
                $0.state = .failed
                $0.errorMessage = e.localizedDescription
                $0.speed = 0
            }
            if Self.browserMightHelp(e) { offerBrowserHandOff(id) }
        }
        scheduleSave()
        pumpQueue()
    }

    // MARK: - Hand-off to the browser

    /// Server refusals and odd responses: a browser (its own cookies, one connection, the site's own flow) may succeed.
    /// Local problems (disk, no network) would fail there too.
    private static func browserMightHelp(_ error: Error) -> Bool {
        if error is HTTPStatusError { return true }
        let e = error as NSError
        if let f = error as? DownloadFailure { return !f.local }
        guard e.domain == NSURLErrorDomain else { return false }
        return ![NSURLErrorNotConnectedToInternet, NSURLErrorCancelled, NSURLErrorNetworkConnectionLost,
                 NSURLErrorCannotCreateFile, NSURLErrorCannotWriteToFile].contains(e.code)
    }

    /// Hosts the browser extensions must not capture right now (see `/ping`).
    var bypassHosts: [String] {
        let now = Date()
        browserBypass = browserBypass.filter { $0.value > now }
        return Array(browserBypass.keys)
    }

    /// The site a download belongs to: the page it was started from, else its own host.
    static func siteHost(of item: DownloadItem) -> String? {
        AppSettings.siteKey(item.referer?.host ?? item.url.host)
    }

    private func offerBrowserHandOff(_ id: UUID) {
        if !handOffQueue.contains(id) { handOffQueue.append(id) }
        guard !handOffPrompting else { return }
        handOffPrompting = true
        DispatchQueue.main.async { [weak self] in self?.promptNextHandOff() }
    }

    private func promptNextHandOff() {
        guard !handOffQueue.isEmpty else { handOffPrompting = false; return }
        let id = handOffQueue.removeFirst()
        guard let item = items.first(where: { $0.id == id }), item.state == .failed else { promptNextHandOff(); return }
        let site = Self.siteHost(of: item) ?? item.url.absoluteString
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.icon = NSApp.applicationIconImage
        alert.messageText = String(localized: "Download in the browser instead?")
        alert.informativeText = String(localized: "“\(item.fileName)” could not be downloaded: \(item.errorMessage ?? "")\n\nSome sites (for example WeTransfer) only allow their downloads in a browser. OER Download Manager can hand this download back to the browser.")
        alert.addButton(withTitle: String(localized: "Download in Browser"))
        alert.addButton(withTitle: String(localized: "Retry Here"))
        alert.addButton(withTitle: String(localized: "Close")).keyEquivalent = "\u{1b}"
        alert.showsSuppressionButton = true
        alert.suppressionButton?.title = String(localized: "Always leave downloads from \(site) to the browser")
        alert.window.level = .floating
        NSApp.activate(ignoringOtherApps: true)
        let response = alert.runModal()
        let always = alert.suppressionButton?.state == .on
        switch response {
        case .alertFirstButtonReturn:
            if always { settings.setBrowserOnly(Self.siteHost(of: item), true) }
            handOffToBrowser(id)
        case .alertSecondButtonReturn:
            if always { settings.setBrowserOnly(Self.siteHost(of: item), true) }
            resume(id)
        default:
            if always { settings.setBrowserOnly(Self.siteHost(of: item), true) }
        }
        promptNextHandOff()
    }

    private static let browserBundleIDs = [
        "chrome": "com.google.Chrome", "brave": "com.brave.Browser", "opera": "com.operasoftware.Opera", "edge": "com.microsoft.edgemac",
        "firefox": "org.mozilla.firefox", "safari": "com.apple.Safari",
    ]

    /// Opens the download in the browser it came from and lets the extension pass it through for a few minutes.
    func handOffToBrowser(_ id: UUID) {
        guard let item = items.first(where: { $0.id == id }) else { return }
        let until = Date().addingTimeInterval(180)
        for host in [item.url.host, item.referer?.host] { if let k = AppSettings.siteKey(host) { browserBypass[k] = until } }
        // A refused signed link is usually spent (one-shot token): reopen the page so the site issues a fresh one.
        var target = item.url
        if let status = item.lastHTTPStatus, [401, 403, 404, 410].contains(status),
           let page = item.referer, ["http", "https"].contains(page.scheme?.lowercased() ?? "") {
            target = page
        }
        let config = NSWorkspace.OpenConfiguration()
        config.activates = true
        if let bid = item.sourceBrowser.flatMap({ Self.browserBundleIDs[$0] }),
           let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bid) {
            NSWorkspace.shared.open([target], withApplicationAt: app, configuration: config)
        } else {
            NSWorkspace.shared.open(target)
        }
        remove(id)
    }

    // MARK: - Instagram (gallery-dl + yt-dlp)

    private func startInstagram(_ item: DownloadItem) {
        let id = item.id
        let mode = item.mediaOptions?.instagramMode ?? InstagramDownloader.detectMode(for: item.url)
        let isReelOnly = (mode == "reel")

        // Reels/Video -> prefer yt-dlp (if available), else gallery-dl
        if isReelOnly, VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) != nil {
            startVideo(item)
            return
        }

        // Photo, Carousel, Stories, Highlights, Profile Bulk -> gallery-dl
        if let galleryDL = InstagramDownloader.locateGalleryDL() {
            update(id) {
                $0.state = .downloading; $0.errorMessage = nil; $0.receivedBytes = 0; $0.speed = 0; $0.totalBytes = -1
                $0.stage = String(localized: "Instagram içeriği indiriliyor (gallery-dl)…")
                $0.log = ""
            }
            let baseDir = URL(fileURLWithPath: settings.downloadDirectory).appendingPathComponent("Instagram", isDirectory: true)
            try? FileManager.default.createDirectory(at: baseDir, withIntermediateDirectories: true)

            var fileCount = 0
            let proc = InstagramDownloader.runGalleryDL(
                executable: galleryDL,
                url: item.url,
                outputDir: baseDir,
                mode: mode,
                cookieFile: item.cookieFile,
                speedLimitKBps: settings.speedLimitKBps,
                onLine: { [weak self] line in
                    DispatchQueue.main.async {
                        self?.update(id) {
                            $0.log = String(($0.log + line + "\n").suffix(6000))
                        }
                    }
                },
                onSavedFile: { [weak self] path in
                    DispatchQueue.main.async {
                        fileCount += 1
                        let fname = URL(fileURLWithPath: path).lastPathComponent
                        self?.update(id) {
                            $0.fileName = fileCount > 1 ? "\(fname) (+\(fileCount - 1))" : fname
                            $0.stage = String(localized: "\(fileCount) Instagram medyası indirildi")
                            if let size = (try? FileManager.default.attributesOfItem(atPath: path))?[.size] as? Int64 {
                                $0.receivedBytes += size
                            }
                        }
                    }
                },
                onFinish: { [weak self] result in
                    DispatchQueue.main.async {
                        guard let self else { return }
                        if case .failure = result,
                           fileCount == 0,
                           (mode == "post" || mode == "reel" || mode == "auto"),
                           VideoDownloader.locateYtDlp(custom: self.settings.ytdlpPath) != nil,
                           let current = self.items.first(where: { $0.id == id }), current.state == .downloading,
                           self.instagramFallbacks.insert(id).inserted {
                            self.update(id) {
                                $0.stage = String(localized: "gallery-dl başarısız oldu, yt-dlp ile deneniyor…")
                            }
                            self.startVideo(current)
                            return
                        }
                        self.handleVideoFinish(id: id, result)
                    }
                }
            )
            videoProcesses[id] = proc
            return
        }

        // gallery-dl kurulu değil -> fotoğraf/albüm/hikaye/profil için tek tıkla otomatik kurulum teklif et
        update(id) {
            $0.state = .downloading; $0.errorMessage = nil; $0.speed = 0
            $0.stage = String(localized: "Instagram fotoğraf/albüm için gallery-dl bekleniyor…")
        }
        if !galleryDLWaiters.contains(id) { galleryDLWaiters.append(id) }
        if !galleryDLPrompting {
            galleryDLPrompting = true
            DispatchQueue.main.async { [weak self] in self?.promptForGalleryDL() }
        }
    }

    private func promptForGalleryDL() {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.icon = NSApp.applicationIconImage
        alert.messageText = settings.L("Instagram fotoğraf/albüm için gallery-dl kurulsun mu?", "Install gallery-dl for Instagram photos & albums?")
        alert.informativeText = settings.L(
            "Bu Instagram bağlantısı fotoğraf, çoklu albüm, hikaye veya profil içeriği. yt-dlp yalnızca video indirir; fotoğraf ve albümler için gallery-dl gerekir.\n\nOER Download Manager şimdi gallery-dl'yi tek tıkla otomatik olarak kendi klasörüne kurabilir.",
            "This Instagram link contains photos, carousels, stories, or a profile. yt-dlp only downloads videos; gallery-dl is needed for photos and albums.\n\nOER Download Manager can install gallery-dl automatically now."
        )
        alert.addButton(withTitle: settings.L("gallery-dl Kur", "Install gallery-dl"))
        alert.addButton(withTitle: settings.L("Şimdi Değil", "Not Now")).keyEquivalent = "\u{1b}"
        alert.window.level = .floating
        NSApp.activate(ignoringOtherApps: true)
        let response = alert.runModal()
        guard response == .alertFirstButtonReturn else {
            failGalleryDLWaiters(settings.L(
                "Instagram fotoğraf/albüm indirmek için Ayarlar ▸ Video & Sosyal bölümünden 'gallery-dl Kur' butonuna tıklayın.",
                "To download Instagram photos/albums, click 'Install gallery-dl' in Settings ▸ Video & Social."
            ))
            return
        }
        for id in galleryDLWaiters { update(id) { $0.stage = self.settings.L("gallery-dl kuruluyor…", "Installing gallery-dl…") } }
        ToolInstaller.shared.installGalleryDL { [weak self] result in
            guard let self else { return }
            switch result {
            case .success:
                self.resumeGalleryDLWaiters()
            case .failure(let e):
                self.failGalleryDLWaiters(self.settings.L(
                    "gallery-dl kurulamadı: \(e.localizedDescription)",
                    "gallery-dl could not be installed: \(e.localizedDescription)"
                ))
            }
        }
    }

    private func resumeGalleryDLWaiters() {
        galleryDLPrompting = false
        let waiting = galleryDLWaiters
        galleryDLWaiters = []
        for id in waiting {
            guard let item = items.first(where: { $0.id == id }), item.state == .downloading else { continue }
            startInstagram(item)
        }
    }

    private func failGalleryDLWaiters(_ message: String) {
        galleryDLPrompting = false
        let waiting = galleryDLWaiters
        galleryDLWaiters = []
        for id in waiting where items.first(where: { $0.id == id })?.state == .downloading {
            update(id) { $0.state = .failed; $0.errorMessage = message; $0.stage = "" }
        }
        scheduleSave()
        pumpQueue()
    }

    // MARK: - Video (yt-dlp)

    private func startVideo(_ item: DownloadItem) {
        let id = item.id
        guard VideoDownloader.validRange(item.mediaOptions?.trimStart ?? "", item.mediaOptions?.trimEnd ?? "") else {
            update(id) { $0.state = .failed; $0.errorMessage = "Geçersiz zaman aralığı / Invalid time range" }
            pumpQueue()
            return
        }
        let tools = ToolInstaller.shared
        if tools.shouldHoldVideoDownloads {
            let updating = tools.ytDlpUpdatePending || tools.busy
            update(id) {
                $0.state = .downloading; $0.errorMessage = nil; $0.speed = 0
                $0.stage = updating ? String(localized: "Updating yt-dlp…") : String(localized: "Checking for yt-dlp updates…")
            }
            tools.whenYtDlpCurrent(updating: { [weak self] in
                self?.update(id) { if $0.state == .downloading { $0.stage = String(localized: "Updating yt-dlp…") } }
            }, then: { [weak self] in
                guard let self, let item = self.items.first(where: { $0.id == id }), item.state == .downloading else { return }
                self.startVideo(item)
            })
            return
        }
        guard let exe = VideoDownloader.locateYtDlp(custom: settings.ytdlpPath) else {
            update(id) {
                $0.state = .failed
                $0.errorMessage = String(localized: "yt-dlp not found. Use “Install yt-dlp” in Settings ▸ Video.")
            }
            pumpQueue()
            return
        }
        if VideoDownloader.isYouTube(item.url), VideoDownloader.locateDeno() == nil,
           !settings.denoPromptSuppressed, !denoDeclinedThisLaunch {
            update(id) { $0.state = .downloading; $0.errorMessage = nil; $0.speed = 0; $0.stage = String(localized: "Waiting for the JavaScript runtime (deno)…") }
            if !denoWaiters.contains(id) { denoWaiters.append(id) }
            if !denoPrompting {
                denoPrompting = true
                DispatchQueue.main.async { [weak self] in self?.promptForDeno() }
            }
            return
        }
        let hasTrim = !(item.mediaOptions?.trimStart?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
            || !(item.mediaOptions?.trimEnd?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
        if hasTrim, VideoDownloader.locateFfmpeg() == nil {
            update(id) {
                $0.state = .failed
                $0.errorMessage = settings.L(
                    "Video kesme (Trim) için FFmpeg gerekli. Ayarlar ▸ Video & Sosyal bölümünden FFmpeg kurun.",
                    "FFmpeg is required for video trimming. Install FFmpeg from Settings ▸ Video & Social."
                )
            }
            pumpQueue()
            return
        }
        let useCookies = !cookielessVideos.contains(id)
        var effectiveOpts = item.mediaOptions
        if noKeyframeTrimVideos.contains(id) {
            var copy = effectiveOpts ?? MediaDownloadOptions()
            copy.trimNoKeyframes = true
            effectiveOpts = copy
        }
        update(id) {
            $0.state = .downloading; $0.errorMessage = nil; $0.receivedBytes = 0; $0.speed = 0; $0.totalBytes = -1
            $0.stage = self.settings.L("Video bilgileri alınıyor…", "Fetching video information…")
            if useCookies && !noKeyframeTrimVideos.contains(id) { $0.log = "" }
        }
        let outDir = destinationDirectory(for: item)
        try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
        let proc = VideoDownloader.run(
            executable: exe, url: item.url, outputDir: outDir, formatArgs: settings.ytdlpFormatArguments,
            headers: item.headers, cookieFile: item.cookieFile, useCookies: useCookies,
            forceIpv4ClearCache: ipv4RetriedVideos.contains(id),
            mediaOptions: effectiveOpts, speedLimitKBps: settings.speedLimitKBps,
            onProgress: { [weak self] p in
                DispatchQueue.main.async {
                    guard let self else { return }
                    var ph = self.videoPhase[id] ?? (0, 0, -1)
                    if p.downloaded < ph.lastDownloaded { ph.base += ph.lastDownloaded }   // new file started
                    ph.lastDownloaded = p.downloaded
                    self.videoPhase[id] = ph
                    let received = ph.base + p.downloaded
                    self.update(id) {
                        $0.receivedBytes = received
                        let phaseTotal = p.total > 0 ? ph.base + p.total : -1
                        $0.totalBytes = max(ph.approxTotal, phaseTotal, received)
                        $0.speed = p.speed
                    }
                }
            },
            onLine: { [weak self] line in
                DispatchQueue.main.async {
                    self?.update(id) {
                        $0.log = String(($0.log + line + "\n").suffix(6000))
                        if let st = VideoDownloader.stage(for: line) { $0.stage = st }
                        if line.hasPrefix("OERFMT|") {
                            let parts = line.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
                            if parts.count > 4 {
                                var cur = self?.videoCodecs[id] ?? ("", "")
                                let vc = parts[3].trimmingCharacters(in: .whitespacesAndNewlines)
                                let ac = parts[4].trimmingCharacters(in: .whitespacesAndNewlines)
                                if !vc.isEmpty && vc.lowercased() != "none" && vc.lowercased() != "na" { cur.vcodec = vc }
                                if !ac.isEmpty && ac.lowercased() != "none" && ac.lowercased() != "na" { cur.acodec = ac }
                                self?.videoCodecs[id] = cur
                            }
                            if parts.count > 5, let n = Double(parts[5]), n > 0 {
                                var ph = self?.videoPhase[id] ?? (0, 0, -1)
                                ph.approxTotal = Int64(n)
                                self?.videoPhase[id] = ph
                                if $0.totalBytes < Int64(n) { $0.totalBytes = Int64(n) }
                            }
                            let actualH = parts.count > 8 ? (Int(parts[8]) ?? 0) : 0
                            let requestedH = $0.mediaOptions?.maxHeight ?? self?.settings.videoMaxHeight ?? 0
                            if requestedH >= 1080 && actualH > 0 && actualH < requestedH {
                                $0.log += "⚠ İstenen kalite (\(requestedH)p) yerine \(actualH)p akış seçildi (FFmpeg/Deno veya oturum kısıtı olabilir).\n"
                            }
                        }
                        if let r = line.range(of: "Destination: ") {
                            var name = URL(fileURLWithPath: String(line[r.upperBound...])).lastPathComponent.precomposedStringWithCanonicalMapping
                            if let m = name.range(of: "\\.f[0-9]+[-a-z0-9]*(?=\\.[a-z0-9]+$)", options: .regularExpression) { name.removeSubrange(m) }
                            $0.fileName = name
                        }
                        if line.hasPrefix("[Merger] Merging formats into \""), let q1 = line.firstIndex(of: "\""), let q2 = line.lastIndex(of: "\""), q1 < q2 {
                            $0.fileName = URL(fileURLWithPath: String(line[line.index(after: q1)..<q2])).lastPathComponent.precomposedStringWithCanonicalMapping
                        }
                    }
                }
            },
            onFinish: { [weak self] result in
                DispatchQueue.main.async { self?.handleVideoFinish(id: id, result) }
            })
        videoProcesses[id] = proc
        videoPhase[id] = (0, 0, -1)
    }

    private func handleVideoFinish(id: UUID, _ result: Result<String?, Error>) {
        videoProcesses[id] = nil
        videoPhase[id] = nil
        let codecs = videoCodecs.removeValue(forKey: id)
        guard let i = index(of: id) else { return }
        var item = items[i]
        guard item.state == .downloading else { return }   // kullanıcı duraklattı/iptal etti
        switch result {
        case .success(let path):
            let finalizeCompletion: (String?) -> Void = { [weak self] finalFilePath in
                guard let self, let idx = self.index(of: id) else { return }
                var done = self.items[idx]
                done.state = .completed
                done.completedAt = Date()
                done.speed = 0
                done.stage = ""
                if let finalFilePath {
                    done.finalPath = finalFilePath
                    done.fileName = URL(fileURLWithPath: finalFilePath).lastPathComponent
                    Self.applyQuarantine(to: URL(fileURLWithPath: finalFilePath), source: done.url)
                    if let size = (try? FileManager.default.attributesOfItem(atPath: finalFilePath))?[.size] as? Int64 {
                        done.totalBytes = size
                        done.receivedBytes = size
                    }
                } else if done.totalBytes > 0 {
                    done.receivedBytes = done.totalBytes
                }
                self.items[idx] = done
                self.notifyCompleted(done)
                DetailWindowManager.shared.didComplete(id: id, autoClose: self.settings.autoCloseDetail)
            }

            if let path, path.lowercased().hasSuffix(".mp4"), VideoDownloader.locateFfmpeg() != nil {
                let vc = codecs?.vcodec ?? ""
                let ac = codecs?.acodec ?? ""
                item.speed = 0
                item.stage = settings.L("MP4 uyumluluğu doğrulanıyor (H.264/AAC)…", "Verifying MP4 compatibility (H.264/AAC)…")
                items[i] = item
                VideoDownloader.ensureCompatibleMP4(
                    fileURL: URL(fileURLWithPath: path),
                    vcodec: vc,
                    acodec: ac,
                    onProcess: { [weak self] proc in
                        self?.videoProcesses[id] = proc
                    },
                    shouldContinue: { [weak self] in
                        guard let self, let idx = self.index(of: id) else { return false }
                        return self.items[idx].state == .downloading
                    },
                    onProgress: { [weak self] pct, label in
                        guard let self, let idx = self.index(of: id), self.items[idx].state == .downloading else { return }
                        self.items[idx].stage = self.settings.L(
                            "H.264 MP4'e dönüştürülüyor (%\(pct) · \(label))…",
                            "Converting to H.264 MP4 (\(pct)% · \(label))…"
                        )
                    },
                    completion: { [weak self] ok in
                        guard let self else { return }
                        self.videoProcesses[id] = nil
                        guard let idx = self.index(of: id), self.items[idx].state == .downloading else { return }
                        guard let ok else {
                            self.items[idx].state = .failed
                            self.items[idx].finalPath = path
                            self.items[idx].errorMessage = "MP4 dönüşümü başarısız. Orijinal korundu. / Original retained."
                            self.items[idx].stage = ""
                            self.scheduleSave()
                            self.pumpQueue()
                            return
                        }
                        if ok {
                            self.items[idx].log += "[OER] MP4 uyumluluğu tamamlandı (H.264/AAC).\n"
                        }
                        finalizeCompletion(path)
                    }
                )
                return
            }
            finalizeCompletion(path)
        case .failure(let e):
            let lowerErr = e.localizedDescription.lowercased()
            // Instagram fotoğraf/albüm bağlantısı yanlışlıkla yt-dlp'ye düşerse otomatik olarak gallery-dl'ye yönlendir
            if !instagramFallbacks.contains(id), InstagramDownloader.isInstagram(item.url),
               (lowerErr.contains("no video formats found") || lowerErr.contains("there is no video")) {
                var opts = item.mediaOptions ?? MediaDownloadOptions()
                opts.instagramMode = "post"
                item.mediaOptions = opts
                item.log += "→ Fotoğraf/albüm içeriği algılandı; gallery-dl ile devam ediliyor…\n"
                items[i] = item
                startInstagram(item)
                return
            }
            if !cookielessVideos.contains(id), VideoDownloader.isYouTube(item.url),
               VideoDownloader.isSignedInClientFailure(e.localizedDescription),
               VideoDownloader.hasCookies(itemCookies: item.cookieFile, targetHost: item.url.host) {
                cookielessVideos.insert(id)
                item.log += String(localized: "→ YouTube rejected the signed-in request; retrying without cookies…") + "\n"
                items[i] = item
                startVideo(item)
                return
            }
            if !ipv4RetriedVideos.contains(id), (lowerErr.contains("http error 403") || lowerErr.contains("403: forbidden")) {
                if VideoDownloader.isYouTube(item.url) { ToolInstaller.shared.checkLatestYtDlp() }
                ipv4RetriedVideos.insert(id)
                cookielessVideos.insert(id)
                item.log += "→ HTTP 403: IPv4 (-4) ve önbellek temizliği (--rm-cache-dir) ile yeniden deneniyor…\n"
                items[i] = item
                startVideo(item)
                return
            }
            let hasTrim = !(item.mediaOptions?.trimStart?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
                || !(item.mediaOptions?.trimEnd?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
            if hasTrim && !noKeyframeTrimVideos.contains(id) {
                noKeyframeTrimVideos.insert(id)
                item.log += "→ Video kesme (Trim) --force-keyframes-at-cuts olmadan yeniden deneniyor…\n"
                items[i] = item
                startVideo(item)
                return
            }
            item.state = .failed
            item.errorMessage = e.localizedDescription
            item.speed = 0
            items[i] = item
        }
        scheduleSave()
        pumpQueue()
    }

    /// Asks once whether to install deno, which yt-dlp needs for YouTube, then starts the waiting downloads.
    private func promptForDeno() {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.icon = NSApp.applicationIconImage
        alert.messageText = String(localized: "Install the JavaScript runtime for YouTube?")
        alert.informativeText = String(localized: "YouTube now requires yt-dlp to run JavaScript (deno) to unlock video streams. Without it, YouTube downloads may fail with errors such as “The page needs to be reloaded” or “n challenge solving failed”.\n\nOER Download Manager can download deno (\(ToolInstaller.denoDownloadSize)) from its official GitHub releases and keep it in its own Application Support folder.")
        alert.addButton(withTitle: String(localized: "Install deno"))
        alert.addButton(withTitle: String(localized: "Not Now")).keyEquivalent = "\u{1b}"
        alert.showsSuppressionButton = true
        alert.suppressionButton?.title = String(localized: "Don’t ask again")
        alert.window.level = .floating
        NSApp.activate(ignoringOtherApps: true)
        let response = alert.runModal()
        if alert.suppressionButton?.state == .on { settings.denoPromptSuppressed = true }
        guard response == .alertFirstButtonReturn else {
            denoDeclinedThisLaunch = true
            resumeDenoWaiters()
            return
        }
        for id in denoWaiters { update(id) { $0.stage = String(localized: "Installing deno…") } }
        ToolInstaller.shared.installDeno { [weak self] result in
            guard let self else { return }
            if case .failure(let e) = result {
                self.denoDeclinedThisLaunch = true   // don't loop on a failing install; Settings ▸ Video can retry
                for id in self.denoWaiters {
                    self.update(id) { $0.log += String(localized: "deno could not be installed: \(e.localizedDescription)") + "\n" }
                }
            }
            self.resumeDenoWaiters()
        }
    }

    private func resumeDenoWaiters() {
        denoPrompting = false
        let waiting = denoWaiters
        denoWaiters = []
        for id in waiting {
            guard let item = items.first(where: { $0.id == id }), item.state == .downloading else { continue }
            startVideo(item)
        }
    }

    // MARK: - Kullanıcı eylemleri

    func pause(_ id: UUID) {
        guard let i = index(of: id), items[i].state.isActive || items[i].state == .queued else { return }
        update(id) { $0.state = .paused; $0.speed = 0 }
        if let p = torrentProcesses[id], p.isRunning { p.terminate() }
        downloaders[id]?.stop()
        if let p = videoProcesses.removeValue(forKey: id) { p.terminate() }
        scheduleSave()
        pumpQueue()
    }

    func resume(_ id: UUID) {
        guard let i = index(of: id), [.paused, .failed, .cancelled].contains(items[i].state) else { return }
        update(id) { $0.state = .queued; $0.errorMessage = nil; $0.lastHTTPStatus = nil }
        instagramFallbacks.remove(id)
        cookielessVideos.remove(id)
        noKeyframeTrimVideos.remove(id)
        ipv4RetriedVideos.remove(id)
        pumpQueue()
    }

    /// Starts a download that is waiting in the queue (added while "Start new downloads immediately" is off),
    /// as soon as a connection slot is free.
    func start(_ id: UUID) {
        guard let i = index(of: id), items[i].state == .queued else { return }
        if activeCount < settings.maxConcurrent { startItem(id) }
    }

    func cancel(_ id: UUID) {
        guard let i = index(of: id) else { return }
        let item = items[i]
        if let p = torrentProcesses[id], p.isRunning { p.terminate() }
        if let dl = downloaders.removeValue(forKey: id) { dl.stop() }
        if let p = videoProcesses.removeValue(forKey: id) { p.terminate() }
        try? FileManager.default.removeItem(at: item.partURL)
        update(id) { $0.state = .cancelled; $0.speed = 0; $0.receivedBytes = 0; $0.segments = [] }
        scheduleSave()
        pumpQueue()
    }

    func remove(_ id: UUID, deleteFile: Bool = false) {
        guard let i = index(of: id) else { return }
        let item = items[i]
        if let p = torrentProcesses[id], p.isRunning { p.terminate() }
        if let dl = downloaders.removeValue(forKey: id) { dl.stop() }
        if let p = videoProcesses.removeValue(forKey: id) { p.terminate() }
        try? FileManager.default.removeItem(at: item.partURL)
        if let cf = item.cookieFile { try? FileManager.default.removeItem(atPath: cf) }
        if deleteFile, let fp = item.finalPath, FileManager.default.fileExists(atPath: fp) {
            // Always move to Trash so the user can recover the file.
            try? FileManager.default.trashItem(at: URL(fileURLWithPath: fp), resultingItemURL: nil)
        }
        items.remove(at: i)
        samples[id] = nil
        scheduleSave()
        pumpQueue()
    }

    func pauseAll() { items.filter { $0.state.isActive || $0.state == .queued }.forEach { pause($0.id) } }
    func resumeAll() {
        items.filter { [.paused, .failed].contains($0.state) }.forEach { resume($0.id) }
        pumpQueue()   // also starts downloads added while "Start new downloads immediately" is off
    }
    func clearFinished() {
        items.filter { [.completed, .cancelled].contains($0.state) }.forEach { remove($0.id) }
    }

    private func resolvedExistingFileURL(for item: DownloadItem) -> URL? {
        let fm = FileManager.default
        if let fp = item.finalPath {
            let nfc = fp.precomposedStringWithCanonicalMapping
            if fm.fileExists(atPath: fp) { return URL(fileURLWithPath: fp) }
            if fm.fileExists(atPath: nfc) { return URL(fileURLWithPath: nfc) }
        }
        let dir = destinationDirectory(for: item)
        let direct = dir.appendingPathComponent(item.fileName)
        if fm.fileExists(atPath: direct.path) { return direct }
        if let contents = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey], options: [.skipsHiddenFiles]) {
            let base = (item.fileName as NSString).deletingPathExtension.precomposedStringWithCanonicalMapping.lowercased()
            if !base.isEmpty, let match = contents.first(where: { $0.deletingPathExtension().lastPathComponent.precomposedStringWithCanonicalMapping.lowercased().contains(base) }) {
                return match
            }
        }
        return nil
    }

    func revealInFinder(_ item: DownloadItem) {
        if let url = resolvedExistingFileURL(for: item) {
            NSWorkspace.shared.activateFileViewerSelecting([url])
        } else {
            let dir = destinationDirectory(for: item)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            NSWorkspace.shared.open(dir)
        }
    }

    func open(_ item: DownloadItem) {
        if let url = resolvedExistingFileURL(for: item) {
            if !NSWorkspace.shared.open(url) {
                NSWorkspace.shared.activateFileViewerSelecting([url])
            }
            return
        }
        let dir = destinationDirectory(for: item)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        NSWorkspace.shared.open(dir)
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = settings.L("Dosya bulunamadı", "File not found")
        alert.informativeText = settings.L(
            "“\(item.fileName)” dosyası diskte bulunamadı (taşınmış veya silinmiş olabilir). İndirme klasörü açıldı.",
            "“\(item.fileName)” could not be found on disk (it may have been moved or deleted). The download folder has been opened."
        )
        alert.runModal()
    }

    func shutdown() {
        pauseAll()
        for process in torrentProcesses.values { process.waitUntilExit() }
        save()
    }

    // MARK: - Hız ölçümü

    private func tick() {
        let now = Date()
        var activeIDs = Set<UUID>()
        for i in items.indices where items[i].state == .downloading && items[i].kind == .file {
            let id = items[i].id
            activeIDs.insert(id)
            let bytes = items[i].receivedBytes
            if let s = samples[id] {
                let dt = now.timeIntervalSince(s.time)
                if dt > 0 {
                    let inst = max(0, Double(bytes - s.bytes) / dt)
                    items[i].speed = items[i].speed == 0 ? inst : items[i].speed * 0.6 + inst * 0.4
                }
            }
            samples[id] = (bytes, now)
        }
        samples = samples.filter { activeIDs.contains($0.key) }
        DetailWindowManager.shared.refreshTitles(items: items)
        tickCount += 1
        if !activeIDs.isEmpty, tickCount % 10 == 0 { save() }   // parça durumu 5 sn'de bir diske
    }

    // MARK: - Kalıcılık

    private func load() {
        guard let data = try? Data(contentsOf: storeURL),
              var arr = try? JSONDecoder().decode([DownloadItem].self, from: data) else { return }
        for i in arr.indices {
            if arr[i].state.isActive || arr[i].state == .queued { arr[i].state = .paused }
            arr[i].speed = 0
        }
        items = arr
        cleanupOrphanParts()
    }

    /// Listede olmayan indirmelerden kalan `.dm-<id>.part` dosyalarını siler.
    private func cleanupOrphanParts() {
        let dir = URL(fileURLWithPath: settings.downloadDirectory)
        guard let names = try? FileManager.default.contentsOfDirectory(atPath: dir.path) else { return }
        let known = Set(items.map { ".dm-\($0.id.uuidString).part" })
        for n in names where n.hasPrefix(".dm-") && n.hasSuffix(".part") && !known.contains(n) {
            try? FileManager.default.removeItem(at: dir.appendingPathComponent(n))
        }
    }

    func flushForUpdate() throws {
        saveWork?.cancel()
        try JSONEncoder().encode(items).write(to: storeURL, options: .atomic)
    }

    private func save() {
        guard let data = try? JSONEncoder().encode(items) else { return }
        try? data.write(to: storeURL, options: .atomic)
    }

    private func scheduleSave() {
        saveWork?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.save() }
        saveWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: w)
    }

    private func writeCookieFile(_ cookies: [[String: Any]], id: UUID) -> String? {
        var lines = ["# Netscape HTTP Cookie File"]
        for c in cookies {
            guard let name = c["name"] as? String, let value = c["value"] as? String,
                  let domain = c["domain"] as? String else { continue }
            let path = c["path"] as? String ?? "/"
            let secure = (c["secure"] as? Bool ?? false) ? "TRUE" : "FALSE"
            let exp = Int64((c["expirationDate"] as? Double) ?? 0)
            let flag = domain.hasPrefix(".") ? "TRUE" : "FALSE"
            lines.append([domain, flag, path, secure, String(exp), name, value].joined(separator: "\t"))
        }
        let dir = supportDir.appendingPathComponent("cookies", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent("\(id.uuidString).txt")
        do {
            try (lines.joined(separator: "\n") + "\n").write(to: url, atomically: true, encoding: .utf8)
            try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
            return url.path
        } catch {
            return nil
        }
    }

    // MARK: - Bildirim

    private func notifyCompleted(_ item: DownloadItem) {
        if settings.showCompletePopup {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                CompletionPopupManager.shared.show(item: item, store: self)
            }
        }
        guard settings.notifyOnComplete, Bundle.main.bundleIdentifier != nil,
              Bundle.main.bundleURL.pathExtension == "app" else { return }
        let content = UNMutableNotificationContent()
        content.title = String(localized: "Download completed")
        content.body = item.fileName
        content.sound = .default
        let req = UNNotificationRequest(identifier: item.id.uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req)
    }

    static let defaultUserAgent =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"

    /// Tags a downloaded file like a browser download would, so Gatekeeper/XProtect assess it on first open.
    static func applyQuarantine(to file: URL, source: URL) {
        var target = file
        var values = URLResourceValues()
        values.quarantineProperties = [
            kLSQuarantineTypeKey as String: kLSQuarantineTypeWebDownload,
            kLSQuarantineAgentNameKey as String: "OER Download Manager",
            kLSQuarantineDataURLKey as String: source.absoluteString,
        ]
        try? target.setResourceValues(values)
    }

    // MARK: - Dosya adı yardımcıları

    static func fileName(from url: URL) -> String {
        var name = url.lastPathComponent.removingPercentEncoding ?? url.lastPathComponent
        if name.isEmpty || name == "/" { name = url.host ?? "download" }
        return name
    }

    static func sanitize(_ s: String) -> String {
        var n = s.replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: ":", with: "_")
            .replacingOccurrences(of: "\0", with: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if n.hasPrefix(".") { n = "_" + n }
        if n.count > 200 {
            let ext = (n as NSString).pathExtension
            let base = String((n as NSString).deletingPathExtension.prefix(180))
            n = ext.isEmpty ? base : base + "." + ext
        }
        return n.isEmpty ? "download" : n
    }

    static func uniqueDestination(for url: URL) -> URL {
        let fm = FileManager.default
        guard fm.fileExists(atPath: url.path) else { return url }
        let dir = url.deletingLastPathComponent()
        let ext = url.pathExtension
        let base = url.deletingPathExtension().lastPathComponent
        var n = 2
        while true {
            let name = ext.isEmpty ? "\(base) (\(n))" : "\(base) (\(n)).\(ext)"
            let candidate = dir.appendingPathComponent(name)
            if !fm.fileExists(atPath: candidate.path) { return candidate }
            n += 1
        }
    }
}
