import Foundation

struct ProbeResult {
    var totalBytes: Int64
    var supportsRanges: Bool
    var suggestedFileName: String?
    var contentType: String?
    var finalURL: URL?
}

/// Tek bir dosyayı N paralel HTTP Range isteğiyle indirir.
/// Tüm durum değişiklikleri `delegateQueue` (seri) üzerinde yapılır; kilit gerekmez.
final class SegmentedDownloader: NSObject, URLSessionDataDelegate {

    struct Configuration {
        var url: URL
        var headers: [String: String]
        var partURL: URL
        var segmentCount: Int
        var minSegmentSize: Int64 = 512 * 1024
        var resumeSegments: [SegmentInfo] = []
        var resumeTotal: Int64 = -1
    }

    private enum Mode { case idle, probing, multi, single }

    var onProbe: ((ProbeResult) -> Void)?
    var onProgress: ((Int64, [SegmentInfo]) -> Void)?
    var onFinish: ((Result<Void, Error>) -> Void)?

    private let config: Configuration
    private let delegateQueue: OperationQueue = {
        let q = OperationQueue()
        q.maxConcurrentOperationCount = 1
        q.name = "dm.segmented-downloader"
        return q
    }()

    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpMaximumConnectionsPerHost = 48
        c.httpShouldUsePipelining = true
        c.networkServiceType = .responsiveData
        c.timeoutIntervalForRequest = 25
        c.timeoutIntervalForResource = 7 * 24 * 3600
        c.httpShouldSetCookies = false
        c.httpCookieAcceptPolicy = .never
        c.waitsForConnectivity = true
        c.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        return URLSession(configuration: c, delegate: self, delegateQueue: delegateQueue)
    }()

    private var mode: Mode = .idle
    private var requestURL: URL
    private var segments: [SegmentInfo] = []
    private var segmentTasks: [Int: (task: URLSessionDataTask, index: Int)] = [:]
    private var retries: [Int: Int] = [:]
    private var pending: [Int] = []          // başlatılmayı bekleyen parça indeksleri
    private var activeLimit = 1              // aynı anda açık bağlantı üst sınırı (429/503'te düşer)
    private var throttledUntil = Date.distantPast
    private static let maxAttempts = 12
    private var probeTask: URLSessionDataTask?
    private var singleTask: URLSessionDataTask?
    private var singleReceived: Int64 = 0
    private var singleTotal: Int64 = -1
    private var fileHandle: FileHandle?
    private static let writeBufferThreshold = 512 * 1024   // 512 KB RAM tamponu (disk I/O azaltma)
    private var segmentBuffers: [Int: (offset: Int64, data: Data)] = [:]
    private var singleBufferOffset: Int64 = 0
    private var singleBuffer = Data()
    private var stopped = false
    private var finished = false
    private var fallbackDone = false
    /// The Range probe was refused: the plain GET (what a browser sends) also has to report the probe result.
    private var probeFromSingle = false
    private var lastReport = Date.distantPast
    private var rateWindowStart = Date()
    private var rateWindowBytes: Int64 = 0

    init(configuration: Configuration) {
        config = configuration
        requestURL = configuration.url
        super.init()
    }

    // MARK: - Kontrol

    func start() {
        delegateQueue.addOperation { [self] in
            let canResume = config.resumeTotal > 0
                && !config.resumeSegments.isEmpty
                && FileManager.default.fileExists(atPath: config.partURL.path)
            if canResume {
                segments = config.resumeSegments
                guard openFile(create: false, preallocate: nil) else { return }
                mode = .multi
                launchPendingSegments()
            } else {
                probe()
            }
        }
    }

    /// Duraklat veya iptal et. Son parça durumu `onProgress` ile bildirilir.
    func stop() {
        delegateQueue.addOperation { [self] in
            guard !finished, !stopped else { return }
            stopped = true
            session.invalidateAndCancel()
            closeFile()
            onProgress?(currentReceived(), segments)
        }
    }

    // MARK: - Yardımcılar

    private func currentReceived() -> Int64 {
        mode == .single ? singleReceived : segments.reduce(0) { $0 + $1.received }
    }

    private static let credentialHeaders: Set<String> = ["cookie", "authorization", "proxy-authorization"]

    /// Credentials (Cookie/Authorization) are only sent to the host the download was requested for,
    /// never to a host reached through a redirect.
    private func sameOrigin(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.host?.lowercased() == config.url.host?.lowercased() && url.scheme?.lowercased() == config.url.scheme?.lowercased()
    }

    private func makeRequest(range: String?) -> URLRequest {
        var r = URLRequest(url: requestURL)
        r.httpMethod = "GET"
        r.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        let allowCredentials = sameOrigin(requestURL)
        for (k, v) in config.headers where allowCredentials || !Self.credentialHeaders.contains(k.lowercased()) {
            r.setValue(v, forHTTPHeaderField: k)
        }
        r.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
        if let range { r.setValue(range, forHTTPHeaderField: "Range") }
        return r
    }

    private func probe() {
        mode = .probing
        let t = session.dataTask(with: makeRequest(range: "bytes=0-0"))
        probeTask = t
        t.resume()
    }

    private func handleProbe(_ http: HTTPURLResponse) {
        let status = http.statusCode
        guard (200...299).contains(status) else {
            // Some servers (signed / one-shot links, anti download-manager checks) refuse a Range request
            // but serve the plain GET a browser would send: try that once before giving up.
            if !fallbackDone, !Self.isThrottle(status) {
                fallbackDone = true
                probeFromSingle = true
                guard openFile(create: true, preallocate: nil) else { return }
                mode = .single
                launchSingle()
            } else {
                fail(HTTPStatusError(status: status))
            }
            return
        }

        var total: Int64 = -1
        var ranges = false
        if status == 206,
           let cr = http.value(forHTTPHeaderField: "Content-Range"),
           let slash = cr.lastIndex(of: "/"),
           let t = Int64(cr[cr.index(after: slash)...].trimmingCharacters(in: .whitespaces)) {
            total = t
            ranges = true
        } else {
            if let cl = http.value(forHTTPHeaderField: "Content-Length"), let n = Int64(cl) {
                total = n
            } else if http.expectedContentLength > 0 {
                total = http.expectedContentLength
            }
            let accept = http.value(forHTTPHeaderField: "Accept-Ranges")?.lowercased() ?? ""
            ranges = total > 0 && accept.contains("bytes")
        }
        if let u = http.url { requestURL = u }

        let name = Self.fileName(fromContentDisposition: http.value(forHTTPHeaderField: "Content-Disposition"))
        let ctype = http.value(forHTTPHeaderField: "Content-Type")?
            .components(separatedBy: ";").first?
            .trimmingCharacters(in: .whitespaces)
        onProbe?(ProbeResult(totalBytes: total, supportsRanges: ranges,
                             suggestedFileName: name, contentType: ctype, finalURL: http.url))

        let count = ranges ? max(1, min(config.segmentCount, Int(total / config.minSegmentSize))) : 1
        if ranges && count > 1 {
            segments = Self.makeSegments(total: total, count: count)
            guard openFile(create: true, preallocate: total) else { return }
            mode = .multi
            launchPendingSegments()
        } else {
            singleTotal = total
            guard openFile(create: true, preallocate: nil) else { return }
            mode = .single
            launchSingle()
        }
    }

    static func makeSegments(total: Int64, count: Int) -> [SegmentInfo] {
        let size = total / Int64(count)
        return (0..<count).map { i in
            let start = Int64(i) * size
            let end = i == count - 1 ? total - 1 : start + size - 1
            return SegmentInfo(start: start, end: end, received: 0)
        }
    }

    private func openFile(create: Bool, preallocate: Int64?) -> Bool {
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: config.partURL.deletingLastPathComponent(), withIntermediateDirectories: true)
            if create || !fm.fileExists(atPath: config.partURL.path) {
                guard fm.createFile(atPath: config.partURL.path, contents: nil) else {
                    throw DownloadFailure(message: String(localized: "Could not create file: \(config.partURL.path)"), local: true)
                }
            }
            let fh = try FileHandle(forWritingTo: config.partURL)
            if let preallocate, preallocate > 0 { try fh.truncate(atOffset: UInt64(preallocate)) }
            fileHandle = fh
            return true
        } catch {
            fail(error)
            return false
        }
    }

    private func flushSegmentBuffer(_ index: Int) throws {
        guard let fh = fileHandle, let buf = segmentBuffers.removeValue(forKey: index), !buf.data.isEmpty else { return }
        try fh.seek(toOffset: UInt64(buf.offset))
        try fh.write(contentsOf: buf.data)
    }

    private func flushSingleBuffer() throws {
        guard let fh = fileHandle, !singleBuffer.isEmpty else { return }
        try fh.seek(toOffset: UInt64(singleBufferOffset))
        try fh.write(contentsOf: singleBuffer)
        singleBuffer.removeAll(keepingCapacity: true)
    }

    private func flushAllBuffers() {
        for idx in Array(segmentBuffers.keys) { try? flushSegmentBuffer(idx) }
        try? flushSingleBuffer()
    }

    private func closeFile() {
        flushAllBuffers()
        try? fileHandle?.close()
        fileHandle = nil
    }

    private func launchPendingSegments() {
        pending = segments.indices.filter { !segments[$0].isDone }
        activeLimit = max(1, config.segmentCount)
        if pending.isEmpty { finishSuccess() } else { fillSlots() }
    }

    /// IDM tarzı dinamik iş paylaşımı: boşta bağlantı kalırsa en büyük kalan parçayı ortadan ikiye böler.
    private func stealWorkIfPossible() -> Bool {
        let minSplit = max(config.minSegmentSize * 2, 1024 * 1024)
        var bestIndex: Int?
        var bestRemaining: Int64 = 0
        for entry in segmentTasks.values {
            let i = entry.index
            let seg = segments[i]
            let rem = seg.length - seg.received
            if rem >= minSplit, rem > bestRemaining {
                bestRemaining = rem
                bestIndex = i
            }
        }
        guard let target = bestIndex else { return false }
        var seg = segments[target]
        let nextOffset = seg.start + seg.received
        let half = (seg.end - nextOffset + 1) / 2
        let newStart = nextOffset + half
        let newEnd = seg.end
        guard newStart <= newEnd else { return false }
        seg.end = newStart - 1
        segments[target] = seg
        let newIndex = segments.count
        segments.append(SegmentInfo(start: newStart, end: newEnd, received: 0))
        pending.append(newIndex)
        return true
    }

    /// Bekleyen parçaları, açık bağlantı sınırını aşmadan başlatır.
    private func fillSlots() {
        guard !stopped, !finished, mode == .multi else { return }
        let wait = throttledUntil.timeIntervalSinceNow
        if wait > 0 {
            DispatchQueue.global().asyncAfter(deadline: .now() + wait + 0.05) { [weak self] in
                self?.delegateQueue.addOperation { self?.fillSlots() }
            }
            return
        }
        while segmentTasks.count < activeLimit {
            if pending.isEmpty && !stealWorkIfPossible() { break }
            let i = pending.removeFirst()
            if segments[i].isDone { continue }
            launchSegment(i)
        }
        if segmentTasks.isEmpty, pending.isEmpty { checkAllDone() }
    }

    /// Sunucu sınırlaması (429/503): bağlantı sayısını düşür, parçayı kuyruğa geri koy.
    private func throttle(segment i: Int, status: Int) {
        try? flushSegmentBuffer(i)
        activeLimit = max(1, min(activeLimit, segmentTasks.count) - 1)
        let attempt = retries[i, default: 0] + 1
        retries[i] = attempt
        guard attempt <= Self.maxAttempts else {
            fail(HTTPStatusError(status: status))
            return
        }
        throttledUntil = Date().addingTimeInterval(min(15, 1.5 * Double(attempt)))
        if !pending.contains(i) { pending.insert(i, at: 0) }
        fillSlots()
    }

    private func launchSegment(_ i: Int) {
        let seg = segments[i]
        let t = session.dataTask(with: makeRequest(range: "bytes=\(seg.start + seg.received)-\(seg.end)"))
        segmentTasks[t.taskIdentifier] = (t, i)
        t.resume()
    }

    private func launchSingle() {
        singleReceived = 0
        let t = session.dataTask(with: makeRequest(range: nil))
        singleTask = t
        t.resume()
    }

    private static func isThrottle(_ status: Int) -> Bool { [408, 425, 429, 500, 502, 503, 504].contains(status) }

    /// Sunucu Range'i yok sayıp 200 döndürdüyse ya da parça isteklerini reddettiyse tek akışa geç.
    private func fallbackToSingle() {
        guard !fallbackDone else { return }
        fallbackDone = true
        let old = segmentTasks
        segmentTasks = [:]
        old.values.forEach { $0.task.cancel() }
        segments = []
        closeFile()
        guard openFile(create: true, preallocate: nil) else { return }
        mode = .single
        launchSingle()
    }

    private func retrySegment(_ i: Int, after error: Error?) {
        try? flushSegmentBuffer(i)
        let attempt = retries[i, default: 0] + 1
        retries[i] = attempt
        guard attempt <= Self.maxAttempts else {
            fail(error ?? DownloadFailure(message: String(localized: "Segment \(i + 1) could not be completed")))
            return
        }
        throttledUntil = max(throttledUntil, Date().addingTimeInterval(min(10, Double(attempt))))
        if !pending.contains(i) { pending.append(i) }
        fillSlots()
    }

    private func checkAllDone() {
        if !segments.isEmpty, segments.allSatisfy(\.isDone) { finishSuccess() }
    }

    private func finishSuccess() {
        guard !finished, !stopped else { return }
        finished = true
        closeFile()
        session.finishTasksAndInvalidate()
        onProgress?(currentReceived(), segments)
        onFinish?(.success(()))
    }

    private func fail(_ error: Error) {
        guard !finished, !stopped else { return }
        finished = true
        closeFile()
        session.invalidateAndCancel()
        onProgress?(currentReceived(), segments)
        onFinish?(.failure(error))
    }

    private func reportProgress() {
        let now = Date()
        guard now.timeIntervalSince(lastReport) > 0.2 else { return }
        lastReport = now
        onProgress?(currentReceived(), segments)
    }

    private static func isCancelled(_ error: Error) -> Bool {
        let e = error as NSError
        return e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled
    }

    // MARK: - URLSessionDataDelegate

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        var req = request
        if !sameOrigin(req.url) {
            for h in Self.credentialHeaders { req.setValue(nil, forHTTPHeaderField: h) }
        }
        completionHandler(req)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard !stopped, !finished else { completionHandler(.cancel); return }
        guard let http = response as? HTTPURLResponse else {
            completionHandler(.cancel)
            fail(DownloadFailure(message: String(localized: "Invalid server response")))
            return
        }

        if dataTask == probeTask {
            completionHandler(.cancel)
            handleProbe(http)
            return
        }

        if let entry = segmentTasks[dataTask.taskIdentifier] {
            switch http.statusCode {
            case 206:
                completionHandler(.allow)
                retries[entry.index] = 0
            case 200:
                completionHandler(.cancel)
                fallbackToSingle()
            case let s where Self.isThrottle(s):
                completionHandler(.cancel)
                segmentTasks[dataTask.taskIdentifier] = nil
                throttle(segment: entry.index, status: http.statusCode)
            default:
                // 401/403/410…: the server accepted the probe but refuses parallel connections — continue on one.
                completionHandler(.cancel)
                if fallbackDone { fail(HTTPStatusError(status: http.statusCode)) } else { fallbackToSingle() }
            }
            return
        }

        if dataTask == singleTask {
            guard (200...299).contains(http.statusCode) else {
                completionHandler(.cancel)
                fail(HTTPStatusError(status: http.statusCode))
                return
            }
            // The real GET may differ from the probe (dynamic responses); trust its Content-Length.
            singleTotal = http.expectedContentLength > 0 ? http.expectedContentLength : -1
            if probeFromSingle {
                probeFromSingle = false
                if let u = http.url { requestURL = u }
                let ctype = http.value(forHTTPHeaderField: "Content-Type")?
                    .components(separatedBy: ";").first?
                    .trimmingCharacters(in: .whitespaces)
                onProbe?(ProbeResult(totalBytes: singleTotal, supportsRanges: false,
                                     suggestedFileName: Self.fileName(fromContentDisposition: http.value(forHTTPHeaderField: "Content-Disposition")),
                                     contentType: ctype, finalURL: http.url))
            }
            completionHandler(.allow)
            return
        }
        completionHandler(.cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard !stopped, !finished, fileHandle != nil else { return }
        do {
            if let entry = segmentTasks[dataTask.taskIdentifier] {
                let idx = entry.index
                var seg = segments[idx]
                let remaining = seg.length - seg.received
                guard remaining > 0 else {
                    try flushSegmentBuffer(idx)
                    segmentTasks[dataTask.taskIdentifier] = nil
                    dataTask.cancel()
                    fillSlots()
                    return
                }
                let chunk = Int64(data.count) > remaining ? data.prefix(Int(remaining)) : data
                let writeOffset = seg.start + seg.received
                if var existing = segmentBuffers[idx] {
                    existing.data.append(chunk)
                    segmentBuffers[idx] = existing
                } else {
                    var d = Data(capacity: Self.writeBufferThreshold)
                    d.append(chunk)
                    segmentBuffers[idx] = (offset: writeOffset, data: d)
                }
                seg.received += Int64(chunk.count)
                segments[idx] = seg
                if (segmentBuffers[idx]?.data.count ?? 0) >= Self.writeBufferThreshold || seg.isDone {
                    try flushSegmentBuffer(idx)
                }
                if seg.isDone {
                    segmentTasks[dataTask.taskIdentifier] = nil
                    dataTask.cancel()
                    activeLimit = min(config.segmentCount, activeLimit + 1)
                    fillSlots()
                }
            } else if dataTask == singleTask {
                if singleBuffer.isEmpty { singleBufferOffset = singleReceived }
                singleBuffer.append(data)
                singleReceived += Int64(data.count)
                if singleBuffer.count >= Self.writeBufferThreshold {
                    try flushSingleBuffer()
                }
            } else {
                return
            }
        } catch {
            fail(error)
            return
        }
        applySpeedLimit(bytes: Int64(data.count))
        reportProgress()
    }

    private func applySpeedLimit(bytes: Int64) {
        let limitKB = AppSettings.shared.speedLimitKBps
        guard limitKB > 0 else { return }
        let limitBytes = Double(limitKB) * 1024.0
        let now = Date()
        let elapsed = now.timeIntervalSince(rateWindowStart)
        if elapsed >= 1.0 {
            rateWindowStart = now
            rateWindowBytes = bytes
            return
        }
        rateWindowBytes += bytes
        let expected = Double(rateWindowBytes) / limitBytes
        if expected > elapsed {
            let delay = min(0.8, expected - elapsed)
            // #16: Seri kuyrukta Thread.sleep yok; görevler kısa süre askıya alınır, duraklat/iptal anında işler
            if delay > 0.01 && !rateSuspended { suspendForRateLimit(delay) }
        }
    }

    private var rateSuspended = false

    private func suspendForRateLimit(_ delay: TimeInterval) {
        let tasks = segmentTasks.values.map { $0.task } + [singleTask].compactMap { $0 }
        guard !tasks.isEmpty else { return }
        rateSuspended = true
        tasks.forEach { $0.suspend() }
        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + delay) { [weak self] in
            self?.delegateQueue.addOperation { [weak self] in
                guard let self else { return }
                self.rateSuspended = false
                guard !self.stopped, !self.finished else { return }
                tasks.forEach { if $0.state == .suspended { $0.resume() } }
            }
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard !stopped, !finished else { return }

        if task == probeTask {
            // Yanıt hiç gelmediyse (bağlantı hatası) başarısız say.
            if mode == .probing, let error { fail(error) }
            return
        }

        if let entry = segmentTasks.removeValue(forKey: task.taskIdentifier) {
            let i = entry.index
            if let error, Self.isCancelled(error) { return }
            if segments[i].isDone {
                activeLimit = min(config.segmentCount, activeLimit + 1)
                fillSlots()
            } else {
                retrySegment(i, after: error)
            }
            return
        }

        if task == singleTask {
            if let error {
                if !Self.isCancelled(error) { fail(error) }
                return
            }
            if singleTotal > 0, singleReceived < singleTotal {
                fail(DownloadFailure(message: String(localized: "Connection closed early (\(singleReceived)/\(singleTotal) bytes)")))
                return
            }
            finishSuccess()
        }
    }

    // MARK: - Content-Disposition & Türkçe Karakter Çözümleme

    static func fileName(fromContentDisposition header: String?) -> String? {
        guard let header, !header.isEmpty else { return nil }
        // RFC 5987: filename*=UTF-8''dosya%20adi.zip
        if let r = header.range(of: "filename\\*\\s*=\\s*[^']*'[^']*'[^;]+", options: [.regularExpression, .caseInsensitive]) {
            let m = String(header[r])
            if let q = m.range(of: "''") {
                let enc = String(m[q.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
                    .trimmingCharacters(in: CharacterSet(charactersIn: "\""))
                if let d = enc.removingPercentEncoding, !d.isEmpty {
                    return fixMojibakeUTF8(d).precomposedStringWithCanonicalMapping
                }
            }
        }
        var rawValue: String?
        if let r = header.range(of: "filename\\s*=\\s*\"[^\"]*\"", options: [.regularExpression, .caseInsensitive]) {
            let m = String(header[r])
            if let q1 = m.firstIndex(of: "\""), let q2 = m.lastIndex(of: "\""), q1 < q2 {
                rawValue = String(m[m.index(after: q1)..<q2])
            }
        } else if let r = header.range(of: "filename\\s*=\\s*[^;]+", options: [.regularExpression, .caseInsensitive]) {
            let m = String(header[r])
            if let eq = m.firstIndex(of: "=") {
                rawValue = String(m[m.index(after: eq)...]).trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        guard var val = rawValue, !val.isEmpty else { return nil }
        if val.contains("=?") { val = decodeRFC2047(val) }
        if val.contains("%"), let pct = val.removingPercentEncoding { val = pct }
        return fixMojibakeUTF8(val).precomposedStringWithCanonicalMapping
    }

    /// Sunucuların UTF-8 baytlarını ISO-8859-1 / Latin-1 içinde göndermesinden kaynaklanan
    /// mojibake bozulmalarını (örn. VÄ°DEOLAR -> VİDEOLAR, Ã§Ä±ktÄ± -> çıktı) onarır.
    static func fixMojibakeUTF8(_ s: String) -> String {
        guard !s.isEmpty else { return s }
        if let latinData = s.data(using: .isoLatin1),
           let utf8 = String(data: latinData, encoding: .utf8),
           utf8 != s,
           !utf8.contains("\u{FFFD}") {
            return utf8
        }
        return s
    }

    /// RFC 2047 (=?UTF-8?B?...?= veya =?UTF-8?Q?...?=) başlık kodlamasını çözer.
    private static func decodeRFC2047(_ s: String) -> String {
        let pattern = "=\\?([^?]+)\\?([BbQq])\\?([^?]+)\\?="
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return s }
        let ns = s as NSString
        let matches = regex.matches(in: s, range: NSRange(location: 0, length: ns.length))
        guard !matches.isEmpty else { return s }
        var result = s
        for m in matches.reversed() {
            let enc = ns.substring(with: m.range(at: 2)).uppercased()
            let payload = ns.substring(with: m.range(at: 3))
            var decoded: String?
            if enc == "B", let d = Data(base64Encoded: payload) {
                decoded = String(data: d, encoding: .utf8)
            } else if enc == "Q" {
                let q = payload.replacingOccurrences(of: "_", with: " ").replacingOccurrences(of: "=", with: "%")
                decoded = q.removingPercentEncoding
            }
            if let decoded {
                result = (result as NSString).replacingCharacters(in: m.range, with: decoded)
            }
        }
        return result
    }
}
