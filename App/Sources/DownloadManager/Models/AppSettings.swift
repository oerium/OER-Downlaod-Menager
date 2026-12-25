import Foundation
import Combine
import SwiftUI

enum AppAccentTheme: String, CaseIterable, Identifiable {
    case emerald, ocean, violet, coral, rose, amber, ruby, slate
    var id: String { rawValue }

    var primary: Color {
        switch self {
        case .emerald: return Color(red: 0.06, green: 0.72, blue: 0.50)
        case .ocean:   return Color(red: 0.05, green: 0.65, blue: 0.91)
        case .violet:  return Color(red: 0.55, green: 0.36, blue: 0.96)
        case .coral:   return Color(red: 0.98, green: 0.45, blue: 0.09)
        case .rose:    return Color(red: 0.93, green: 0.28, blue: 0.60)
        case .amber:   return Color(red: 0.92, green: 0.70, blue: 0.03)
        case .ruby:    return Color(red: 0.94, green: 0.27, blue: 0.27)
        case .slate:   return Color(red: 0.39, green: 0.45, blue: 0.55)
        }
    }

    var secondary: Color {
        switch self {
        case .emerald: return Color(red: 0.20, green: 0.85, blue: 0.62)
        case .ocean:   return Color(red: 0.22, green: 0.74, blue: 0.97)
        case .violet:  return Color(red: 0.65, green: 0.55, blue: 0.98)
        case .coral:   return Color(red: 0.98, green: 0.57, blue: 0.24)
        case .rose:    return Color(red: 0.96, green: 0.45, blue: 0.71)
        case .amber:   return Color(red: 0.98, green: 0.80, blue: 0.08)
        case .ruby:    return Color(red: 0.97, green: 0.44, blue: 0.44)
        case .slate:   return Color(red: 0.58, green: 0.64, blue: 0.72)
        }
    }

    func label(isTurkish: Bool) -> String {
        switch self {
        case .emerald: return isTurkish ? "Zümrüt" : "Emerald"
        case .ocean:   return isTurkish ? "Okyanus" : "Ocean"
        case .violet:  return isTurkish ? "Gece Moru" : "Violet"
        case .coral:   return isTurkish ? "Mercan" : "Coral"
        case .rose:    return isTurkish ? "Gül" : "Rose"
        case .amber:   return isTurkish ? "Kehribar" : "Amber"
        case .ruby:    return isTurkish ? "Yakut" : "Ruby"
        case .slate:   return isTurkish ? "Grafit" : "Slate"
        }
    }
}

enum AppAppearanceMode: String, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light:  return .light
        case .dark:   return .dark
        }
    }

    func label(isTurkish: Bool) -> String {
        switch self {
        case .system: return isTurkish ? "Sistem" : "System"
        case .light:  return isTurkish ? "Açık" : "Light"
        case .dark:   return isTurkish ? "Koyu" : "Dark"
        }
    }
}

final class AppSettings: ObservableObject {
    static let shared = AppSettings()
    #if MAC25_ISOLATED
    private let defaults = UserDefaults(suiteName: "com.oerium.oerdownloadmanager.mac25") ?? UserDefaults.standard
    #else
    private let defaults = UserDefaults.standard
    #endif

    @Published var segmentCount: Int { didSet { defaults.set(segmentCount, forKey: "segmentCount") } }
    @Published var maxConcurrent: Int { didSet { defaults.set(maxConcurrent, forKey: "maxConcurrent") } }
    @Published var serverPort: Int { didSet { defaults.set(serverPort, forKey: "serverPort") } }
    @Published var downloadDirectory: String { didSet { defaults.set(downloadDirectory, forKey: "downloadDirectory") } }
    @Published var ytdlpPath: String { didSet { defaults.set(ytdlpPath, forKey: "ytdlpPath") } }
    @Published var videoFormat: String { didSet { defaults.set(videoFormat, forKey: "videoFormat") } }   // custom -f (overrides pickers when non-empty)
    @Published var videoContainer: String { didSet { defaults.set(videoContainer, forKey: "videoContainer") } } // mp4 | mkv | webm | original
    @Published var videoMaxHeight: Int { didSet { defaults.set(videoMaxHeight, forKey: "videoMaxHeight") } }   // 0 = best, -1 = audio m4a, -2 = audio mp3
    @Published var autoStart: Bool { didSet { defaults.set(autoStart, forKey: "autoStart") } }
    @Published var notifyOnComplete: Bool { didSet { defaults.set(notifyOnComplete, forKey: "notifyOnComplete") } }
    @Published var showCompletePopup: Bool { didSet { defaults.set(showCompletePopup, forKey: "showCompletePopup") } }
    @Published var showDetailOnStart: Bool { didSet { defaults.set(showDetailOnStart, forKey: "showDetailOnStart") } }
    @Published var autoCloseDetail: Bool { didSet { defaults.set(autoCloseDetail, forKey: "autoCloseDetail") } }
    @Published var watchClipboard: Bool { didSet { defaults.set(watchClipboard, forKey: "watchClipboard") } }
    @Published var captureGroupIDs: Set<String> { didSet { defaults.set(Array(captureGroupIDs).sorted(), forKey: "captureGroupIDs") } }
    @Published var customExtensions: String { didSet { defaults.set(customExtensions, forKey: "customExtensions") } }
    @Published var onboardingDone: Bool { didSet { defaults.set(onboardingDone, forKey: "onboardingDone") } }
    @Published var organizeByCategory: Bool { didSet { defaults.set(organizeByCategory, forKey: "organizeByCategory") } }
    @Published var checkForUpdates: Bool { didSet { defaults.set(checkForUpdates, forKey: "checkForUpdates") } }
    /// Keep the main window closed at launch; the app is reachable from the menu bar icon.
    @Published var startInMenuBar: Bool { didSet { defaults.set(startInMenuBar, forKey: "startInMenuBar") } }
    /// Show the Dock icon only while a window is open.
    @Published var hideDockIcon: Bool { didSet { defaults.set(hideDockIcon, forKey: "hideDockIcon") } }
    /// One-shot flag: the login item was offered/registered automatically after setup.
    @Published var loginItemAutoRegistered: Bool { didSet { defaults.set(loginItemAutoRegistered, forKey: "loginItemAutoRegistered") } }
    /// The user chose “Don't ask again” on the deno install prompt for YouTube downloads.
    @Published var denoPromptSuppressed: Bool { didSet { defaults.set(denoPromptSuppressed, forKey: "denoPromptSuppressed") } }
    /// Check for a newer yt-dlp at launch and install it before the next video download.
    @Published var autoUpdateYtDlp: Bool { didSet { defaults.set(autoUpdateYtDlp, forKey: "autoUpdateYtDlp") } }
    /// Global download speed limit in KB/s (0 = unlimited).
    @Published var speedLimitKBps: Int { didSet { defaults.set(speedLimitKBps, forKey: "speedLimitKBps") } }
    /// GitHub repository slug (owner/repo) for automatic release update checks.
    @Published var githubUpdateRepo: String { didSet { defaults.set(githubUpdateRepo, forKey: "githubUpdateRepo") } }
    /// Default subtitle languages for YouTube SRT downloads.
    @Published var subtitleLanguages: String { didSet { defaults.set(subtitleLanguages, forKey: "subtitleLanguages") } }
    /// UI language ("tr" or "en") — switches live across the app.
    @Published var appLanguage: String {
        didSet {
            defaults.set(appLanguage, forKey: "appLanguage")
            defaults.set([appLanguage], forKey: "AppleLanguages")
        }
    }
    /// Accent color theme identifier (emerald, ocean, violet, coral, rose, amber, ruby, slate).
    @Published var accentThemeID: String { didSet { defaults.set(accentThemeID, forKey: "accentThemeID") } }
    /// Appearance mode identifier (system, light, dark).
    @Published var appearanceModeID: String { didSet { defaults.set(appearanceModeID, forKey: "appearanceModeID") } }

    var accentTheme: AppAccentTheme { AppAccentTheme(rawValue: accentThemeID) ?? .emerald }
    var appearanceMode: AppAppearanceMode { AppAppearanceMode(rawValue: appearanceModeID) ?? .system }
    var isTurkish: Bool { appLanguage != "en" }
    func L(_ tr: String, _ en: String) -> String { isTurkish ? tr : en }

    /// Sites whose downloads stay in the browser (hosts without "www."; subdomains match too).
    @Published var browserOnlySites: [String] { didSet { defaults.set(browserOnlySites, forKey: "browserOnlySites") } }

    static func siteKey(_ host: String?) -> String? {
        guard var h = host?.lowercased().trimmingCharacters(in: .whitespaces), !h.isEmpty else { return nil }
        if h.hasPrefix("www.") { h.removeFirst(4) }
        return h
    }

    func setBrowserOnly(_ host: String?, _ on: Bool) {
        guard let key = Self.siteKey(host) else { return }
        if on { if !browserOnlySites.contains(key) { browserOnlySites.append(key); browserOnlySites.sort() } }
        else { browserOnlySites.removeAll { $0 == key } }
    }

    /// All file extensions (lowercase, no dot) the app should capture.
    var captureExtensions: [String] { CaptureTypes.extensions(groupIDs: captureGroupIDs, custom: customExtensions) }

    static let defaultDownloadDir: String = {
        let downloads = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first?.path ?? NSHomeDirectory() + "/Downloads"
        #if MAC25_ISOLATED
        return downloads + "/OER Download Manager Mac25"
        #else
        return downloads + "/OER Download Manager"
        #endif
    }()

    private init() {
        segmentCount = defaults.object(forKey: "segmentCount") as? Int ?? 12
        maxConcurrent = defaults.object(forKey: "maxConcurrent") as? Int ?? 4
        #if MAC25_ISOLATED
        serverPort = defaults.object(forKey: "serverPort") as? Int ?? 48225
        #else
        serverPort = defaults.object(forKey: "serverPort") as? Int ?? 48219
        #endif
        downloadDirectory = defaults.string(forKey: "downloadDirectory") ?? Self.defaultDownloadDir
        ytdlpPath = defaults.string(forKey: "ytdlpPath") ?? ""
        videoFormat = defaults.string(forKey: "videoFormat") ?? ""
        videoContainer = defaults.string(forKey: "videoContainer") ?? "mp4"
        videoMaxHeight = defaults.object(forKey: "videoMaxHeight") as? Int ?? 1080
        autoStart = defaults.object(forKey: "autoStart") as? Bool ?? true
        notifyOnComplete = defaults.object(forKey: "notifyOnComplete") as? Bool ?? true
        showCompletePopup = defaults.object(forKey: "showCompletePopup") as? Bool ?? true
        showDetailOnStart = defaults.object(forKey: "showDetailOnStart") as? Bool ?? true
        autoCloseDetail = defaults.object(forKey: "autoCloseDetail") as? Bool ?? false
        watchClipboard = defaults.object(forKey: "watchClipboard") as? Bool ?? true
        captureGroupIDs = Set(defaults.stringArray(forKey: "captureGroupIDs") ?? Array(CaptureTypes.defaultGroupIDs))
        customExtensions = defaults.string(forKey: "customExtensions") ?? ""
        onboardingDone = defaults.object(forKey: "onboardingDone") as? Bool ?? false
        organizeByCategory = defaults.object(forKey: "organizeByCategory") as? Bool ?? true
        checkForUpdates = defaults.object(forKey: "checkForUpdates") as? Bool ?? true
        startInMenuBar = defaults.object(forKey: "startInMenuBar") as? Bool ?? true
        hideDockIcon = defaults.object(forKey: "hideDockIcon") as? Bool ?? true
        loginItemAutoRegistered = defaults.object(forKey: "loginItemAutoRegistered") as? Bool ?? false
        denoPromptSuppressed = defaults.object(forKey: "denoPromptSuppressed") as? Bool ?? false
        autoUpdateYtDlp = defaults.object(forKey: "autoUpdateYtDlp") as? Bool ?? true
        speedLimitKBps = defaults.object(forKey: "speedLimitKBps") as? Int ?? 0
        let savedRepo = defaults.string(forKey: "githubUpdateRepo")
        if let savedRepo, !savedRepo.isEmpty, savedRepo != "okanerdagi/oer-download-manager" {
            githubUpdateRepo = savedRepo
        } else {
            githubUpdateRepo = "oerium/OER-Downlaod-Menager"
            defaults.set("oerium/OER-Downlaod-Menager", forKey: "githubUpdateRepo")
        }
        subtitleLanguages = defaults.string(forKey: "subtitleLanguages") ?? "tr,en"
        appLanguage = defaults.string(forKey: "appLanguage") ?? "tr"
        accentThemeID = defaults.string(forKey: "accentThemeID") ?? AppAccentTheme.emerald.rawValue
        appearanceModeID = defaults.string(forKey: "appearanceModeID") ?? AppAppearanceMode.system.rawValue
        browserOnlySites = defaults.stringArray(forKey: "browserOnlySites") ?? []
    }

    /// yt-dlp arguments for the chosen format/quality.
    var ytdlpFormatArguments: [String] {
        let custom = videoFormat.trimmingCharacters(in: .whitespaces)
        if !custom.isEmpty { return ["-f", custom, "--merge-output-format", videoContainer == "original" ? "mkv" : videoContainer] }
        if videoMaxHeight == -1 { return ["-f", "ba/b", "-x", "--audio-format", "m4a", "--audio-quality", "0"] }
        if videoMaxHeight == -2 { return ["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "0"] }
        let h = videoMaxHeight > 0 ? "[height<=\(videoMaxHeight)]" : ""
        var expr: String
        var args: [String] = []
        switch videoContainer {
        case "mp4":
            // Resolution & FPS first (so 4K/2K VP9/AV1 are never downgraded to 480p H.264);
            // prefer H.264 + AAC only as a tie-breaker at the same resolution.
            expr = "bv*\(h)+ba/b\(h)"
            args = ["-S", "res,fps,vcodec:h264,acodec:aac,ext:mp4:m4a", "--merge-output-format", "mp4"]
        case "webm":
            expr = "bv*\(h)[ext=webm]+ba[ext=webm]/bv*\(h)+ba/b\(h)"
            args = ["--merge-output-format", "webm"]
        case "mkv":
            expr = "bv*\(h)+ba/b\(h)"
            args = ["--merge-output-format", "mkv"]
        default:
            expr = "bv*\(h)+ba/b\(h)"
        }
        return ["-f", expr] + args
    }
}
