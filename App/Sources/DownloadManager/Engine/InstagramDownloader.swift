import Foundation

/// Instagram indirici: Fotoğraf, çoklu gönderi (carousel), Hikaye (Stories), Öne Çıkanlar (Highlights)
/// ve toplu profil indirmeleri için gallery-dl kullanır; Reels/Video için yt-dlp'ye akıllı yönlendirme yapar.
enum InstagramDownloader {

    static func isInstagram(_ url: URL) -> Bool {
        let host = url.host?.lowercased() ?? ""
        return host == "instagram.com" || host.hasSuffix(".instagram.com") || host == "instagr.am"
    }

    static func isGallerySite(_ url: URL) -> Bool {
        let host = url.host?.lowercased() ?? ""
        return isInstagram(url)
            || host == "behance.net" || host.hasSuffix(".behance.net")
            || host == "pinterest.com" || host.hasSuffix(".pinterest.com") || host == "pin.it"
    }

    static func detectMode(for url: URL) -> String {
        let lower = url.absoluteString.lowercased()
        if lower.contains("/stories/") || lower.contains("/s/") || lower.contains("story_media_id") {
            return "stories"
        }
        if lower.contains("/reel/") || lower.contains("/reels/") || lower.contains("/tv/") {
            return "reel"
        }
        if lower.contains("/p/") {
            return "post"
        }
        let comps = url.pathComponents.filter { $0 != "/" && !$0.isEmpty }
        let reserved = ["explore", "accounts", "direct", "reels", "p", "reel", "stories", "tv"]
        if comps.count == 1, !reserved.contains(comps[0].lowercased()) {
            return "profile"
        }
        return "auto"
    }

    static func extractUsername(from url: URL) -> String? {
        let comps = url.pathComponents.filter { $0 != "/" && !$0.isEmpty }
        guard let first = comps.first else { return nil }
        if first.lowercased() == "stories", comps.count >= 2 { return comps[1] }
        let reserved = ["p", "reel", "reels", "tv", "stories", "explore", "s", "direct", "accounts"]
        return reserved.contains(first.lowercased()) ? nil : first
    }

    static func locateGalleryDL() -> String? {
        let candidates = [
            ToolInstaller.userGalleryDLPath,
            VideoDownloader.helpersDirectory.appendingPathComponent("gallery-dl").path,
            "/opt/homebrew/bin/gallery-dl",
            "/usr/local/bin/gallery-dl",
            NSHomeDirectory() + "/.local/bin/gallery-dl",
            NSHomeDirectory() + "/Library/Python/3.13/bin/gallery-dl",
            NSHomeDirectory() + "/Library/Python/3.12/bin/gallery-dl",
            NSHomeDirectory() + "/Library/Python/3.11/bin/gallery-dl",
            NSHomeDirectory() + "/Library/Python/3.9/bin/gallery-dl",
        ]
        for c in candidates where FileManager.default.isExecutableFile(atPath: c) { return c }
        for dir in (ProcessInfo.processInfo.environment["PATH"] ?? "").split(separator: ":") {
            let p = "\(dir)/gallery-dl"
            if FileManager.default.isExecutableFile(atPath: p) { return p }
        }
        return nil
    }

    @discardableResult
    static func runGalleryDL(
        executable: String,
        url: URL,
        outputDir: URL,
        mode: String,
        cookieFile: String?,
        speedLimitKBps: Int,
        onLine: @escaping (String) -> Void,
        onSavedFile: @escaping (String) -> Void,
        onFinish: @escaping (Result<String?, Error>) -> Void
    ) -> Process {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: executable)

        var targetDir = outputDir
        if let user = extractUsername(from: url) {
            targetDir = outputDir.appendingPathComponent("@\(DownloadStore.sanitize(user))", isDirectory: true)
        }
        try? FileManager.default.createDirectory(at: targetDir, withIntermediateDirectories: true)

        var args = [
            "-D", targetDir.path,
            "--no-mtime",
            "--retries", "4",
            "-o", "extractor.instagram.videos=true",
            "-o", "extractor.instagram.include=all",
            "-o", "downloader.http.chunk-size=1048576",
            "-o", "downloader.http.timeout=20",
        ]

        if mode == "stories" {
            args += ["-o", "extractor.instagram.stories=true", "-o", "extractor.instagram.highlights=true"]
        } else if mode == "profile" {
            args += ["-o", "extractor.instagram.posts=true", "-o", "extractor.instagram.reels=true"]
        }

        if speedLimitKBps > 0 {
            args += ["--limit-rate", "\(speedLimitKBps)k"]
        }

        if let cf = VideoDownloader.mergedCookieFile(itemCookies: cookieFile, targetHost: url.host) {
            args += ["--cookies", cf]
        }

        args.append(url.absoluteString)
        p.arguments = args
        p.environment = VideoDownloader.environment()
        p.currentDirectoryURL = targetDir

        let out = Pipe(), err = Pipe()
        p.standardOutput = out
        p.standardError = err

        let lock = NSRecursiveLock()
        var lastSavedPath: String?
        var savedCount = 0
        var lastError: String?
        var outBuf = Data()
        var errBuf = Data()

        func handle(_ raw: String, isError: Bool) {
            let line = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !line.isEmpty else { return }
            if line.hasPrefix("/") || line.hasPrefix("# /") {
                let path = line.hasPrefix("# ") ? String(line.dropFirst(2)) : line
                lock.lock()
                lastSavedPath = path
                savedCount += 1
                lock.unlock()
                onSavedFile(path)
            }
            if isError {
                lock.lock(); lastError = line; lock.unlock()
            }
            onLine(line)
        }

        func drain(_ buf: inout Data, _ data: Data, isError: Bool) {
            buf.append(data)
            while let nl = buf.firstIndex(of: 0x0A) {
                let lineData = buf[buf.startIndex..<nl]
                buf.removeSubrange(buf.startIndex...nl)
                if let s = String(data: lineData, encoding: .utf8) { handle(s, isError: isError) }
            }
        }

        let eof = DispatchGroup()
        eof.enter(); eof.enter()
        out.fileHandleForReading.readabilityHandler = { fh in
            let d = fh.availableData
            if d.isEmpty { fh.readabilityHandler = nil; eof.leave(); return }
            lock.lock(); drain(&outBuf, d, isError: false); lock.unlock()
        }
        err.fileHandleForReading.readabilityHandler = { fh in
            let d = fh.availableData
            if d.isEmpty { fh.readabilityHandler = nil; eof.leave(); return }
            lock.lock(); drain(&errBuf, d, isError: true); lock.unlock()
        }

        p.terminationHandler = { proc in
            _ = eof.wait(timeout: .now() + 3)
            out.fileHandleForReading.readabilityHandler = nil
            err.fileHandleForReading.readabilityHandler = nil
            lock.lock()
            drain(&outBuf, Data([0x0A]), isError: false)
            drain(&errBuf, Data([0x0A]), isError: true)
            let finalPath = lastSavedPath ?? targetDir.path
            let count = savedCount
            let errText = lastError
            lock.unlock()

            if proc.terminationStatus == 0 || count > 0 {
                onFinish(.success(count > 1 ? targetDir.path : finalPath))
            } else {
                let msg = errText ?? String(localized: "Instagram indirmesi başarısız oldu (kod \(proc.terminationStatus)). Gizli hesap veya Hikaye için Ayarlar → Site Girişi'nden Instagram hesabınla giriş yap.")
                onFinish(.failure(DownloadFailure(message: msg)))
            }
        }

        do {
            try p.run()
        } catch {
            onFinish(.failure(error))
        }
        return p
    }
}
