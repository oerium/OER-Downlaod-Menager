import Foundation

enum OERUsageCounter {
    private static let installIdKey = "oer_usage_install_id"
    private static let lastPingKey = "oer_usage_last_ping"
    private static let endpointConfigURL = URL(string: "https://raw.githubusercontent.com/oerium/NotchDisplay/main/docs/usage-endpoint.txt")!
    private static let allowedPrefix = "https://script.google.com/macros/s/"

    static func schedule() {
        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 15) {
            pingIfNeeded()
        }
    }

    private static func todayString() -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(secondsFromGMT: 0)
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    private static func pingIfNeeded() {
        let defaults = UserDefaults.standard
        let today = todayString()
        if defaults.string(forKey: lastPingKey) == today { return }

        let installId: String
        if let existing = defaults.string(forKey: installIdKey), !existing.isEmpty {
            installId = existing
        } else {
            let generated = UUID().uuidString
            defaults.set(generated, forKey: installIdKey)
            installId = generated
        }

        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 5
        cfg.timeoutIntervalForResource = 10
        let session = URLSession(configuration: cfg)

        var fetchReq = URLRequest(url: endpointConfigURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 5)
        fetchReq.httpMethod = "GET"

        session.dataTask(with: fetchReq) { data, response, error in
            guard error == nil,
                  let httpResp = response as? HTTPURLResponse,
                  (200..<300).contains(httpResp.statusCode),
                  let data = data,
                  let rawText = String(data: data, encoding: .utf8) else {
                session.finishTasksAndInvalidate()
                return
            }

            let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
            guard trimmed.hasPrefix(allowedPrefix), let postURL = URL(string: trimmed) else {
                session.finishTasksAndInvalidate()
                return
            }

            let version = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.0.0"
            let payload: [String: String] = [
                "installId": installId,
                "app": "OER Download Manager",
                "os": "macOS",
                "version": version
            ]
            guard let body = try? JSONSerialization.data(withJSONObject: payload) else {
                session.finishTasksAndInvalidate()
                return
            }

            var postReq = URLRequest(url: postURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 5)
            postReq.httpMethod = "POST"
            postReq.setValue("application/json", forHTTPHeaderField: "Content-Type")
            postReq.httpBody = body

            session.dataTask(with: postReq) { _, postResp, postErr in
                if postErr == nil,
                   let postHTTP = postResp as? HTTPURLResponse,
                   (200..<300).contains(postHTTP.statusCode) {
                    UserDefaults.standard.set(today, forKey: lastPingKey)
                }
                session.finishTasksAndInvalidate()
            }.resume()
        }.resume()
    }
}
