import Foundation

/// yt-dlp sarmalayıcısı. Uygulama içine gömülü ikiliyi (Contents/Helpers) tercih eder,
/// yoksa sistemdeki yt-dlp'yi arar.
enum VideoDownloader {

    static var helpersDirectory: URL {
        Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers")
    }

    static func locateYtDlp(custom: String) -> String? {
        let candidates = [
            custom,
            ToolInstaller.userYtDlpOnedirPath,
            helpersDirectory.deletingLastPathComponent().appendingPathComponent("Resources/yt-dlp-onedir/yt-dlp_macos").path,
            ToolInstaller.userYtDlpPath,
            helpersDirectory.appendingPathComponent("yt-dlp").path,
            "/opt/homebrew/bin/yt-dlp",
            "/usr/local/bin/yt-dlp",
            NSHomeDirectory() + "/.local/bin/yt-dlp",
        ]
        for c in candidates where !c.isEmpty && FileManager.default.isExecutableFile(atPath: c) { return c }
        for dir in (ProcessInfo.processInfo.environment["PATH"] ?? "").split(separator: ":") {
            let p = "\(dir)/yt-dlp"
            if FileManager.default.isExecutableFile(atPath: p) { return p }
        }
        return nil
    }

    static func locateFfmpeg() -> String? {
        let candidates = [
            ToolInstaller.userFfmpegPath,
            helpersDirectory.appendingPathComponent("ffmpeg").path,
            "/opt/homebrew/bin/ffmpeg",
            "/usr/local/bin/ffmpeg",
        ]
        for c in candidates where FileManager.default.isExecutableFile(atPath: c) { return c }
        for dir in (ProcessInfo.processInfo.environment["PATH"] ?? "").split(separator: ":") {
            let p = "\(dir)/ffmpeg"
            if FileManager.default.isExecutableFile(atPath: p) { return p }
        }
        return nil
    }

    /// deno is the JavaScript runtime yt-dlp uses to solve YouTube's n/signature challenges.
    /// Without it YouTube downloads fail or lose formats (see https://github.com/yt-dlp/yt-dlp/wiki/EJS).
    static func locateDeno() -> String? {
        let candidates = [
            ToolInstaller.userDenoPath,
            helpersDirectory.appendingPathComponent("deno").path,
            "/opt/homebrew/bin/deno",
            "/usr/local/bin/deno",
            NSHomeDirectory() + "/.deno/bin/deno",
        ]
        return candidates.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    static func isYouTube(_ url: URL) -> Bool {
        let host = url.host?.lowercased() ?? ""
        return ["youtube.com", "youtu.be", "youtube-nocookie.com"].contains { host == $0 || host.hasSuffix("." + $0) }
    }

    /// YouTube rejects the signed-in clients yt-dlp picks when cookies are passed
    /// ("The page needs to be reloaded", yt-dlp#17389); the same video usually works without cookies.
    static func isSignedInClientFailure(_ message: String) -> Bool {
        message.localizedCaseInsensitiveContains("page needs to be reloaded")
    }

    static func environment() -> [String: String] {
        var env = ProcessInfo.processInfo.environment
        let extra = [ToolInstaller.binDirectory.path, helpersDirectory.path, "/opt/homebrew/bin", "/usr/local/bin", NSHomeDirectory() + "/.local/bin"]
        env["PATH"] = (extra + [env["PATH"] ?? "/usr/bin:/bin"]).joined(separator: ":")
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONUTF8"] = "1"
        // Bundled/static macOS ffmpeg (OpenSSL) needs SSL_CERT_FILE to verify HTTPS URLs during --download-sections (trim)
        if env["SSL_CERT_FILE"] == nil {
            let caCandidates = [
                "/etc/ssl/cert.pem",
                "/opt/homebrew/etc/ca-certificates/cert.pem",
                "/opt/homebrew/etc/openssl@3/cert.pem",
                "/usr/local/etc/openssl@3/cert.pem",
            ]
            if let ca = caCandidates.first(where: { FileManager.default.fileExists(atPath: $0) }) {
                env["SSL_CERT_FILE"] = ca
                if env["REQUESTS_CA_BUNDLE"] == nil { env["REQUESTS_CA_BUNDLE"] = ca }
                if env["CURL_CA_BUNDLE"] == nil { env["CURL_CA_BUNDLE"] = ca }
            }
        }
        return env
    }

    /// Combines the per-download cookie file (from the browser extension) with the shared
    /// site-login cookie file into one temporary Netscape file. The site-login jar is only
    /// attached when the target host belongs to one of the domains the user signed in to.
    static func hasCookies(itemCookies: String?, targetHost: String?) -> Bool {
        if let c = itemCookies, FileManager.default.fileExists(atPath: c) { return true }
        let host = targetHost?.lowercased() ?? ""
        return SiteLoginManager.shared.domains.contains { host == $0 || host.hasSuffix("." + $0) }
    }

    static func mergedCookieFile(itemCookies: String?, targetHost: String?) -> String? {
        let item = itemCookies.flatMap { FileManager.default.fileExists(atPath: $0) ? $0 : nil }
        let host = targetHost?.lowercased() ?? ""
        let siteMatches = SiteLoginManager.shared.domains.contains { host == $0 || host.hasSuffix("." + $0) }
        let site = siteMatches ? SiteLoginManager.cookieFilePath : nil
        switch (item, site) {
        case (nil, nil): return nil
        case (let a?, nil): return a
        case (nil, let b?): return b
        case (let a?, let b?):
            let body = ((try? String(contentsOfFile: b, encoding: .utf8)) ?? "") + "\n" + ((try? String(contentsOfFile: a, encoding: .utf8)) ?? "")
            // #9: Birleşik çerezler kullanıcıya özel 0700 klasörde tutulur ve eskiyenler temizlenir (/tmp'de birikmez)
            cleanupMergedCookies(olderThan: 6 * 3600)
            let dir = mergedCookiesDirectory
            let tmp = dir.appendingPathComponent("oer-cookies-\(UUID().uuidString).txt")
            guard (try? body.write(to: tmp, atomically: true, encoding: .utf8)) != nil else { return a }
            try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: tmp.path)
            return tmp.path
        }
    }

    static var mergedCookiesDirectory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("OER Download Manager/session-cookies", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return dir
    }

    /// Eski birleşik çerez dosyalarını siler (uygulama açılışında tümü, çalışırken belirli yaştan eskiler).
    static func cleanupMergedCookies(olderThan age: TimeInterval = 0) {
        let fm = FileManager.default
        let now = Date()
        for dir in [mergedCookiesDirectory, fm.temporaryDirectory] {
            guard let items = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]) else { continue }
            for url in items where url.lastPathComponent.hasPrefix("oer-cookies-") && url.pathExtension == "txt" {
                let mod = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                if age == 0 || now.timeIntervalSince(mod) > age { try? fm.removeItem(at: url) }
            }
        }
    }

    struct Progress {
        var downloaded: Int64
        var total: Int64
        var speed: Double
    }

    /// Turns a yt-dlp log line into a user-facing phase description, if it marks a new phase.
    static func stage(for line: String) -> String? {
        if line.hasPrefix("[download] Destination:") {
            let name = line.replacingOccurrences(of: "[download] Destination: ", with: "")
            let lower = name.lowercased()
            // yt-dlp names intermediate files <title>.f<formatid>.<ext>
            if let r = lower.range(of: "\\.f[0-9]+[-a-z0-9]*\\.(m4a|webm|opus|mp3|aac|ogg)$", options: .regularExpression), r.upperBound == lower.endIndex {
                return String(localized: "Downloading audio…")
            }
            if lower.range(of: "\\.f[0-9]+[-a-z0-9]*\\.[a-z0-9]+$", options: .regularExpression) != nil {
                return String(localized: "Downloading video…")
            }
            return String(localized: "Downloading…")
        }
        if line.hasPrefix("[Merger]") { return String(localized: "Merging video and audio (ffmpeg)…") }
        if line.hasPrefix("[VideoRemuxer]") || line.hasPrefix("[VideoConvertor]") { return String(localized: "Converting container (ffmpeg)…") }
        if line.hasPrefix("[ExtractAudio]") { return String(localized: "Extracting audio (ffmpeg)…") }
        if line.hasPrefix("OERFMT|") {
            let p = line.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
            guard p.count >= 6 else { return nil }
            var parts: [String] = []
            if p[1] != "NA", !p[1].isEmpty { parts.append(p[1]) }
            if p[2] != "NA" { parts.append(p[2].uppercased()) }
            if let v = p[3].split(separator: ".").first, p[3] != "NA", p[3] != "none" { parts.append(String(v)) }
            if let n = Double(p[5]), n > 0 { parts.append("~" + Fmt.size(Int64(n))) }
            return String(localized: "Selected: \(parts.joined(separator: " · "))")
        }
        if line.contains("has already been downloaded") { return String(localized: "File already downloaded") }
        return nil
    }

    @discardableResult
    static func run(executable: String,
                    url: URL,
                    outputDir: URL,
                    formatArgs: [String],
                    headers: [String: String],
                    cookieFile: String?,
                    useCookies: Bool = true,
                    forceIpv4ClearCache: Bool = false,
                    mediaOptions: MediaDownloadOptions? = nil,
                    speedLimitKBps: Int = 0,
                    onProgress: @escaping (Progress) -> Void,
                    onLine: @escaping (String) -> Void,
                    onFinish: @escaping (Result<String?, Error>) -> Void) -> Process {

        let p = Process()
        p.executableURL = URL(fileURLWithPath: executable)
        let isPlaylist = mediaOptions?.downloadPlaylist == true
        let outputTemplate = isPlaylist
            ? outputDir.appendingPathComponent("%(playlist_title,title)s/%(playlist_index)02d - %(title).120B [%(id)s].%(ext)s").path
            : outputDir.appendingPathComponent("%(title).150B [%(id)s].%(ext)s").path

        let hasTrim = !(mediaOptions?.trimStart?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
            || !(mediaOptions?.trimEnd?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)

        var args = [
            "-4", "--socket-timeout", "10",
            "--newline", isPlaylist ? "--yes-playlist" : "--no-playlist", "--no-colors", "--progress", "--no-simulate", "--no-mtime", "--no-quiet",
            "--encoding", "utf-8",
            "--retries", "5",
            "--fragment-retries", "5",
            "-o", outputTemplate,
            "--progress-template",
            "download:DMP|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s",
            "--print", "after_move:OER_FINAL_PATH:%(filepath)s",
            "--print", "before_dl:OERFMT|%(resolution)s|%(ext)s|%(vcodec)s|%(acodec)s|%(filesize_approx)s|%(format_id)s|%(duration)s|%(height)s",
        ]
        if forceIpv4ClearCache {
            args += ["--rm-cache-dir"]
        }
        if !hasTrim {
            args += ["-N", Self.isYouTube(url) ? "8" : "12", "--buffer-size", "16K", "--http-chunk-size", "10M"]
        }
        let isMetaOnly = mediaOptions?.subtitlesOnly == true || mediaOptions?.thumbnailOnly == true
        // Never use aria2c for YouTube DASH/HLS streams (causes 403/throttling & corrupt remuxes)
        if !hasTrim, !isMetaOnly, !Self.isYouTube(url), let aria2 = TorrentDownloader.locate() {
            var ariaArgs = "aria2c:-x 16 -s 16 -k 1M --file-allocation=none --summary-interval=1"
            if speedLimitKBps > 0 {
                ariaArgs += " --max-overall-download-limit=\(speedLimitKBps)K"
            }
            args += ["--downloader", aria2, "--downloader-args", ariaArgs]
        }

        if isMetaOnly { args += ["--print", "before_dl:OER_FINAL_PATH:%(filename)s"] }
        if isPlaylist, let itemsSel = mediaOptions?.playlistItems, !itemsSel.trimmingCharacters(in: .whitespaces).isEmpty {
            args += ["--playlist-items", itemsSel.trimmingCharacters(in: .whitespaces)]
        }

        if mediaOptions?.subtitlesOnly == true {
            let langs = mediaOptions?.subtitleLangs ?? AppSettings.shared.subtitleLanguages
            args += [
                "--skip-download", "--write-subs", "--write-auto-subs",
                "--sub-langs", langs,
                "--sub-format", "srt/vtt/best",
                "--sleep-subtitles", "2",
                "--extractor-retries", "3",
                "--ignore-errors"
            ]
            if locateFfmpeg() != nil { args += ["--convert-subs", "srt"] }
        } else if mediaOptions?.thumbnailOnly == true {
            args += ["--skip-download", "--write-thumbnail", "--convert-thumbnails", "jpg"]
        } else if let audioFmt = mediaOptions?.audioFormat, !audioFmt.isEmpty {
            args += ["-f", "ba/b", "-x", "--audio-format", audioFmt, "--audio-quality", "0"]
            if audioFmt.lowercased() == "wav" {
                args += ["--postprocessor-args", "ExtractAudio:-ar 48000"]
            }
        } else if let maxH = mediaOptions?.maxHeight, maxH > 0 {
            let h = "[height<=\(maxH)]"
            args += ["-f", "bv*\(h)+ba/b\(h)",
                     "-S", "res,fps,vcodec:h264,acodec:aac,ext:mp4:m4a",
                     "--merge-output-format", "mp4"]
        } else {
            args += formatArgs
        }

        if mediaOptions?.embedSubtitles == true && mediaOptions?.subtitlesOnly != true {
            let langs = mediaOptions?.subtitleLangs ?? AppSettings.shared.subtitleLanguages
            args += ["--write-subs", "--write-auto-subs", "--sub-langs", langs, "--convert-subs", "srt"]
        }

        let tStart = normalizeTimestamp(mediaOptions?.trimStart ?? "")
        let tEnd = normalizeTimestamp(mediaOptions?.trimEnd ?? "")
        if !tStart.isEmpty || !tEnd.isEmpty {
            let startToken = tStart.isEmpty ? "00:00:00" : tStart
            let endToken = tEnd.isEmpty ? "inf" : tEnd
            args += ["--download-sections", "*\(startToken)-\(endToken)"]
            if !(mediaOptions?.trimNoKeyframes ?? false) {
                args += ["--force-keyframes-at-cuts"]
            }
        }

        if speedLimitKBps > 0 {
            args += ["--limit-rate", "\(speedLimitKBps)K"]
        }

        if let ff = locateFfmpeg() { args += ["--ffmpeg-location", ff] }
        if let ua = headers["User-Agent"], !ua.isEmpty { args += ["--user-agent", ua] }
        if let ref = headers["Referer"], !ref.isEmpty { args += ["--referer", ref] }
        if useCookies, let cf = mergedCookieFile(itemCookies: cookieFile, targetHost: url.host) { args += ["--cookies", cf] }
        if Self.isYouTube(url), let deno = locateDeno() {
            args += ["--js-runtimes", "deno:" + deno, "--remote-components", "ejs:github"]
        }
        args.append(url.absoluteString)
        p.arguments = args
        p.environment = environment()
        p.currentDirectoryURL = outputDir

        let out = Pipe(), err = Pipe()
        p.standardOutput = out
        p.standardError = err

        let lock = NSRecursiveLock()   // drain() holds it while handle() re-enters for finalPath/lastError
        var finalPath: String?
        var lastError: String?
        var outBuf = Data()
        var errBuf = Data()

        func handle(line raw: String, isError: Bool) {
            let line = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !line.isEmpty else { return }
            if line.hasPrefix("DMP|") {
                let parts = line.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
                guard parts.count >= 5 else { return }
                func num(_ s: String) -> Int64 { Int64(Double(s) ?? -1) }
                let downloaded = max(0, num(parts[1]))
                var total = num(parts[2])
                if total <= 0 { total = num(parts[3]) }
                onProgress(Progress(downloaded: downloaded, total: total, speed: max(0, Double(parts[4]) ?? 0)))
                return
            }
            if line.hasPrefix("OER_FINAL_PATH:") {
                let p = String(line.dropFirst("OER_FINAL_PATH:".count)).trimmingCharacters(in: .whitespacesAndNewlines).precomposedStringWithCanonicalMapping
                if !p.isEmpty, p != "NA" {
                    lock.lock(); finalPath = p; lock.unlock()
                }
                return
            }
            if isError && line.hasPrefix("ERROR") {
                lock.lock(); lastError = line; lock.unlock()
            }
            onLine(line)
        }

        func drain(_ buffer: inout Data, _ incoming: Data, isError: Bool) {
            buffer.append(incoming)
            while let nl = buffer.firstIndex(of: 0x0A) {
                let lineData = buffer[buffer.startIndex..<nl]
                buffer.removeSubrange(buffer.startIndex...nl)
                if let s = String(data: lineData, encoding: .utf8) { handle(line: s, isError: isError) }
            }
        }

        // EOF on both pipes is signalled through the group; termination waits for it (with a timeout)
        // instead of a blocking readDataToEndOfFile(), which can hang if a grandchild keeps the pipe open.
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
            let path = finalPath
            let errText = lastError
            lock.unlock()
            if proc.terminationStatus == 0 {
                guard let path, let output = verifiedOutput(path, directory: outputDir,
                    subtitles: mediaOptions?.subtitlesOnly == true, thumbnail: mediaOptions?.thumbnailOnly == true) else {
                    onFinish(.failure(DownloadFailure(message: "Çıktı dosyası doğrulanamadı / Missing output file")))
                    return
                }
                onFinish(.success(output))
            } else {
                onFinish(.failure(DownloadFailure(message: errText ?? String(localized: "yt-dlp exited with code \(proc.terminationStatus)"))))
            }
        }

        do {
            try p.run()
        } catch {
            onFinish(.failure(error))
        }
        return p
    }

    static func verifiedOutput(_ path: String, directory: URL, subtitles: Bool, thumbnail: Bool) -> String? {
        let root = directory.resolvingSymlinksInPath().standardizedFileURL.path + "/"
        let file = URL(fileURLWithPath: path, relativeTo: directory).standardizedFileURL
        func usable(_ url: URL) -> Bool {
            guard url.resolvingSymlinksInPath().path.hasPrefix(root),
                  let info = try? url.resourceValues(forKeys: [.isRegularFileKey,.fileSizeKey]),
                  info.isRegularFile == true, (info.fileSize ?? 0) > 0 else { return false }
            return true
        }
        if !subtitles && !thumbnail { return usable(file) ? file.path : nil }
        let stem = file.deletingPathExtension().lastPathComponent + "."
        let types = subtitles ? ["vtt","srt","ass","ttml"] : ["jpg","jpeg","webp","png"]
        let files = try? FileManager.default.contentsOfDirectory(at: file.deletingLastPathComponent(), includingPropertiesForKeys: nil)
        return files?.first { $0.lastPathComponent.hasPrefix(stem) && types.contains($0.pathExtension.lowercased()) && usable($0) }?.path
    }

    /// Normalizes flexible user timestamps ("90", "1:30", "1.30", "01:30", "00:01:30") into HH:MM:SS.
    static func normalizeTimestamp(_ raw: String) -> String {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return "" }
        if s.lowercased() == "inf" { return "inf" }
        let fields = s.replacingOccurrences(of: ".", with: ":").components(separatedBy: ":")
        let n = fields.compactMap { Int($0) }
        guard (1...3).contains(fields.count), fields.count == n.count,
              fields.allSatisfy({ !$0.isEmpty && $0.allSatisfy { $0.isASCII && $0.isNumber } }),
              n.allSatisfy({ $0 >= 0 && $0 <= 99999999 }),
              fields.count == 1 || (n.last! < 60 && (fields.count < 3 || n[1] < 60)) else { return "" }
        let total = n.reduce(0) { $0 * 60 + $1 }
        return String(format: "%02lld:%02lld:%02lld", total / 3600, total / 60 % 60, total % 60)
    }

    static func timestampToSeconds(_ raw: String) -> Int? {
        let fields = normalizeTimestamp(raw).split(separator: ":").compactMap { Int($0) }
        return fields.count == 3 ? fields.reduce(0) { $0 * 60 + $1 } : nil
    }

    static func validRange(_ start: String, _ end: String) -> Bool {
        let s = start.trimmingCharacters(in: .whitespacesAndNewlines)
        let e = end.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let begin = timestampToSeconds(s.isEmpty ? "0" : s) else { return false }
        if e.isEmpty || e.lowercased() == "inf" { return true }
        guard let finish = timestampToSeconds(e) else { return false }
        return begin < finish
    }

    /// Checks if an MP4 file contains QuickLook/QuickTime-incompatible codecs (VP9/AV1/Opus)
    /// and automatically remuxes/transcodes it in-place to H.264 + AAC (using Apple VideoToolbox hardware encoder first).
    static func needsMP4CompatibilityFix(vcodec: String, acodec: String) -> (video: Bool, audio: Bool) {
        let v = vcodec.lowercased()
        let a = acodec.lowercased()
        let badVideo = !v.isEmpty && v != "none" && v != "na" && (v.hasPrefix("vp9") || v.hasPrefix("vp09") || v.hasPrefix("av01") || v == "av1" || v.hasPrefix("vp8"))
        let badAudio = !a.isEmpty && a != "none" && a != "na" && (a.contains("opus") || a.contains("vorbis") || a.contains("flac"))
        return (badVideo, badAudio)
    }

    /// Inspects the actual merged MP4 file with `ffmpeg -i` so we never rely solely on yt-dlp stdout ordering.
    /// Also returns total duration in seconds for live FFmpeg transcode progress reporting.
    static func probeMP4Compatibility(fileURL: URL, ffmpeg: String) -> (video: Bool, audio: Bool, durationSec: Double) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: ffmpeg)
        p.arguments = ["-hide_banner", "-i", fileURL.path]
        p.environment = environment()
        let errPipe = Pipe()
        p.standardOutput = FileHandle.nullDevice
        p.standardError = errPipe
        do {
            try p.run()
            let data = errPipe.fileHandleForReading.readDataToEndOfFile()
            p.waitUntilExit()
            let text = String(data: data, encoding: .utf8) ?? ""
            var badVideo = false
            var badAudio = false
            var durationSec: Double = 0
            for line in text.split(whereSeparator: \.isNewline) {
                let l = line.lowercased()
                if l.contains("duration:") {
                    if let r = l.range(of: #"duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)"#, options: .regularExpression) {
                        let raw = String(l[r]).replacingOccurrences(of: "duration:", with: "").trimmingCharacters(in: .whitespaces)
                        let parts = raw.split(separator: ":").compactMap { Double($0) }
                        if parts.count == 3 {
                            durationSec = parts[0] * 3600 + parts[1] * 60 + parts[2]
                        }
                    }
                } else if l.contains("stream #") && l.contains("video:") {
                    if l.contains("video: vp9") || l.contains("video: vp8") || l.contains("video: av1") || l.contains("video: av01") {
                        badVideo = true
                    }
                } else if l.contains("stream #") && l.contains("audio:") {
                    if l.contains("audio: opus") || l.contains("audio: vorbis") || l.contains("audio: flac") {
                        badAudio = true
                    }
                }
            }
            return (badVideo, badAudio, durationSec)
        } catch {
            return (false, false, 0)
        }
    }

    static func ensureCompatibleMP4(fileURL: URL,
                                    vcodec: String,
                                    acodec: String,
                                    onProcess: ((Process) -> Void)? = nil,
                                    shouldContinue: (() -> Bool)? = nil,
                                    onProgress: ((Int, String) -> Void)? = nil,
                                    completion: @escaping (Bool?) -> Void) {
        guard fileURL.pathExtension.lowercased() == "mp4",
              FileManager.default.fileExists(atPath: fileURL.path),
              let ffmpeg = locateFfmpeg() else {
            completion(false)
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let probed = probeMP4Compatibility(fileURL: fileURL, ffmpeg: ffmpeg)
            let hint = needsMP4CompatibilityFix(vcodec: vcodec, acodec: acodec)
            let fix = (video: probed.video || hint.video, audio: probed.audio || hint.audio)
            guard fix.video || fix.audio else {
                DispatchQueue.main.async { completion(false) }
                return
            }

            let tmpURL = fileURL.deletingLastPathComponent()
                .appendingPathComponent(".oer_compat_\(UUID().uuidString.prefix(8)).mp4")
            let totalUs = probed.durationSec > 0 ? probed.durationSec * 1_000_000.0 : 0

            // #15: İptal edildiyse (yoklama sırasında da) FFmpeg başlatılmaz ve dosya değiştirilmez
            func keepGoing() -> Bool {
                guard let shouldContinue else { return true }
                return Thread.isMainThread ? shouldContinue() : DispatchQueue.main.sync(execute: shouldContinue)
            }

            func runFFmpeg(_ codecArgs: [String], label: String) -> Bool {
                guard keepGoing() else { return false }
                try? FileManager.default.removeItem(at: tmpURL)
                let p = Process()
                p.executableURL = URL(fileURLWithPath: ffmpeg)
                p.arguments = ["-y", "-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-i", fileURL.path, "-map", "0:v:0?", "-map", "0:a:0?"] + codecArgs + ["-movflags", "+faststart", tmpURL.path]
                p.environment = environment()
                let outPipe = Pipe()
                p.standardOutput = outPipe
                p.standardError = FileHandle.nullDevice

                var buf = Data()
                var lastPct = -1
                outPipe.fileHandleForReading.readabilityHandler = { fh in
                    let d = fh.availableData
                    if d.isEmpty { fh.readabilityHandler = nil; return }
                    buf.append(d)
                    while let nl = buf.firstIndex(of: 0x0A) {
                        let lineData = buf[buf.startIndex..<nl]
                        buf.removeSubrange(buf.startIndex...nl)
                        if let line = String(data: lineData, encoding: .utf8),
                           line.hasPrefix("out_time_us="), totalUs > 0,
                           let us = Double(line.dropFirst("out_time_us=".count).trimmingCharacters(in: .whitespacesAndNewlines)) {
                            let pct = max(0, min(99, Int((us / totalUs) * 100.0)))
                            if pct != lastPct {
                                lastPct = pct
                                DispatchQueue.main.async { onProgress?(pct, label) }
                            }
                        }
                    }
                }

                DispatchQueue.main.async { onProcess?(p) }
                do {
                    try p.run()
                    p.waitUntilExit()
                    outPipe.fileHandleForReading.readabilityHandler = nil
                    if p.terminationStatus == 0,
                       let attrs = try? FileManager.default.attributesOfItem(atPath: tmpURL.path),
                       let sz = attrs[.size] as? Int64, sz > 1024 {
                        return true
                    }
                } catch {
                    outPipe.fileHandleForReading.readabilityHandler = nil
                }
                try? FileManager.default.removeItem(at: tmpURL)
                return false
            }

            let audioArgs = fix.audio ? ["-c:a", "aac", "-b:a", "192k"] : ["-c:a", "copy"]
            var ok = false
            if !fix.video && fix.audio {
                ok = runFFmpeg(["-c:v", "copy"] + audioArgs, label: "AAC")
            } else {
                // Hardware VideoToolbox encoder first (-b:v 24M works across all FFmpeg builds on Apple Silicon & Intel)
                ok = runFFmpeg(["-c:v", "h264_videotoolbox", "-b:v", "24M", "-allow_sw", "1", "-pix_fmt", "yuv420p", "-tag:v", "avc1"] + audioArgs, label: "VideoToolbox")
                if !ok {
                    ok = runFFmpeg(["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-tag:v", "avc1"] + audioArgs, label: "x264")
                }
            }
            // Both paths are siblings. POSIX rename leaves the original intact on failure.
            if !keepGoing() {
                try? FileManager.default.removeItem(at: tmpURL)
                DispatchQueue.main.async { completion(false) }
                return
            }
            let replaced = ok && Darwin.rename(tmpURL.path, fileURL.path) == 0
            if !replaced { try? FileManager.default.removeItem(at: tmpURL) }
            DispatchQueue.main.async { completion(replaced ? true : nil) }
        }
    }

    /// One-click FFmpeg quick converter for already downloaded media files (mp3, wav, m4a, mp4_edit).
    private(set) static var activeConversions = 0
    static func quickConvert(inputURL: URL,
                             format: String,
                             trimStart: String = "",
                             trimEnd: String = "",
                             completion: @escaping (Result<URL, Error>) -> Void) {
        guard let ffmpeg = locateFfmpeg() else {
            completion(.failure(DownloadFailure(message: AppSettings.shared.L(
                "FFmpeg bulunamadı. Ayarlar → Araçlar bölümünden kurabilirsiniz.",
                "FFmpeg not found. Install it from Settings → Tools."
            ))))
            return
        }

        let dir = inputURL.deletingLastPathComponent()
        let base = inputURL.deletingPathExtension().lastPathComponent
        let ext: String
        let suffix: String
        var outArgs: [String] = []

        switch format {
        case "mp3":
            ext = "mp3"; suffix = "_oer"
            outArgs = ["-vn", "-c:a", "libmp3lame", "-b:a", "320k"]
        case "wav":
            ext = "wav"; suffix = "_oer"
            outArgs = ["-vn", "-c:a", "pcm_s16le", "-ar", "48000"]
        case "m4a":
            ext = "m4a"; suffix = "_oer"
            outArgs = ["-vn", "-c:a", "aac", "-b:a", "256k"]
        default: // mp4_edit (Premiere / AE friendly H.264 + AAC)
            ext = "mp4"; suffix = "_kurgu"
            outArgs = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"]
        }

        var outputURL = dir.appendingPathComponent("\(base)\(suffix).\(ext)")
        var idx = 1
        while FileManager.default.fileExists(atPath: outputURL.path) {
            outputURL = dir.appendingPathComponent("\(base)\(suffix)_\(idx).\(ext)")
            idx += 1
        }

        var args = ["-y"]
        let ns = normalizeTimestamp(trimStart)
        let ne = normalizeTimestamp(trimEnd)
        if !ns.isEmpty { args += ["-ss", ns] }
        args += ["-i", inputURL.path]
        guard validRange(trimStart, trimEnd) else {
            completion(.failure(DownloadFailure(message: "Geçersiz zaman aralığı / Invalid time range")))
            return
        }
        if let end = timestampToSeconds(ne) {
            args += ["-t", String(end - (timestampToSeconds(ns) ?? 0))]
        }
        args += outArgs + [outputURL.path]
        activeConversions += 1

        DispatchQueue.global(qos: .userInitiated).async {
            defer { DispatchQueue.main.async { activeConversions -= 1 } }
            let p = Process()
            p.executableURL = URL(fileURLWithPath: ffmpeg)
            p.arguments = args
            p.environment = environment()
            let errPipe = Pipe()
            p.standardError = errPipe
            do {
                try p.run()
                let diagnostics = errPipe.fileHandleForReading.readDataToEndOfFile()
                p.waitUntilExit()
                if p.terminationStatus == 0 {
                    DispatchQueue.main.async { completion(.success(outputURL)) }
                } else {
                    let errStr = String(data: diagnostics, encoding: .utf8) ?? ""
                    let last = errStr.split(separator: "\n").last.map(String.init) ?? "FFmpeg exit \(p.terminationStatus)"
                    DispatchQueue.main.async { completion(.failure(DownloadFailure(message: last))) }
                }
            } catch {
                DispatchQueue.main.async { completion(.failure(error)) }
            }
        }
    }
}
