import AppKit
import ServiceManagement

extension Notification.Name {
    /// Ask the SwiftUI scene layer to open (or bring forward) the main window.
    static let showMainWindow = Notification.Name("MCShowMainWindow")
}

/// Keeps the app living cleanly in the top menu bar (no Dock icon when `hideDockIcon` is enabled),
/// while still reliably opening and focusing windows on demand.
final class AppPresence {
    static let shared = AppPresence()
    private let settings = AppSettings.shared
    private var observers: [NSObjectProtocol] = []

    /// Direct SwiftUI `openWindow(id: "main")` bridge registered by the active SwiftUI scene.
    var openMainWindowHandler: (() -> Void)?

    /// Whether this launch should leave the main window closed (first launch always shows it for onboarding).
    var startsHidden: Bool {
        (settings.startInMenuBar || ProcessInfo.processInfo.arguments.contains("--oer-updated")) && settings.onboardingDone
    }

    /// Called from `applicationWillFinishLaunching`, before any window exists.
    func prepareLaunch() {
        applyDockPreference()
        if !startsHidden {
            DispatchQueue.main.async { NSApp.activate(ignoringOtherApps: true) }
        }
    }

    /// Called from `applicationDidFinishLaunching`; fallback for systems without `defaultLaunchBehavior` (macOS < 15).
    func finishLaunch() {
        if startsHidden, #unavailable(macOS 15.0) {
            for w in NSApp.windows where Self.isMainWindow(w) { w.close() }
        }
        applyDockPreference()
    }

    /// Opens the main window and brings it to the front (works reliably in `.accessory` menu-bar-only mode).
    func showMainWindow() {
        if !settings.hideDockIcon {
            showInDock()
        }
        if let existing = NSApp.windows.first(where: { Self.isMainWindow($0) }) {
            if existing.isMiniaturized { existing.deminiaturize(nil) }
            existing.makeKeyAndOrderFront(nil)
            existing.orderFrontRegardless()
            NSApp.activate(ignoringOtherApps: true)
            return
        }
        openMainWindowHandler?()
        NotificationCenter.default.post(name: .showMainWindow, object: nil)
        bringMainWindowToFront()
    }

    /// Ensures the main window comes straight to the foreground after SwiftUI `openWindow(id: "main")`.
    func bringMainWindowToFront() {
        NSApp.activate(ignoringOtherApps: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) {
            NSApp.activate(ignoringOtherApps: true)
            if let win = NSApp.windows.first(where: { Self.isMainWindow($0) }) {
                if win.isMiniaturized { win.deminiaturize(nil) }
                win.makeKeyAndOrderFront(nil)
                win.orderFrontRegardless()
            }
        }
    }

    /// Brings the Settings window to the foreground after `openSettings()`.
    func bringSettingsWindowToFront() {
        NSApp.activate(ignoringOtherApps: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) {
            NSApp.activate(ignoringOtherApps: true)
            if let win = NSApp.windows.first(where: { Self.isSettingsWindow($0) }) {
                if win.isMiniaturized { win.deminiaturize(nil) }
                win.makeKeyAndOrderFront(nil)
                win.orderFrontRegardless()
            }
        }
    }

    func showInDock() {
        guard !settings.hideDockIcon else { return }
        guard NSApp.activationPolicy() != .regular else { return }
        NSApp.setActivationPolicy(.regular)
        DispatchQueue.main.async { NSApp.activate(ignoringOtherApps: true) }
    }

    /// Re-evaluate after launch or when the user toggles "hide Dock icon" in Settings.
    func applyDockPreference() {
        if settings.hideDockIcon {
            if NSApp.activationPolicy() != .accessory {
                NSApp.setActivationPolicy(.accessory)
            }
        } else {
            if NSApp.activationPolicy() != .regular {
                NSApp.setActivationPolicy(.regular)
                DispatchQueue.main.async { NSApp.activate(ignoringOtherApps: true) }
            }
        }
    }

    static func isMainWindow(_ w: NSWindow) -> Bool {
        if w.identifier?.rawValue.contains("main") == true { return true }
        if w.title == "OER Download Manager" && isRegularWindow(w) { return true }
        return false
    }

    static func isSettingsWindow(_ w: NSWindow) -> Bool {
        let id = w.identifier?.rawValue.lowercased() ?? ""
        if id.contains("settings") || id.contains("preferences") { return true }
        let t = w.title.lowercased()
        return (t.contains("settings") || t.contains("ayarlar") || t.contains("preferences")) && isRegularWindow(w)
    }

    /// Titled, user-facing windows: the main window, Settings, wizard, download detail windows.
    static func isRegularWindow(_ w: NSWindow) -> Bool {
        guard w.styleMask.contains(.titled), !(w is NSPanel) else { return false }
        let cls = String(describing: type(of: w))
        return !cls.contains("StatusBar") && !cls.contains("Popover") && !cls.contains("MenuWindow")
    }
}

/// "Open at login" via SMAppService (macOS 13+). Enabled once by default after the first-run setup.
enum LoginItem {
    static var isEnabled: Bool { SMAppService.mainApp.status == .enabled }

    static func setEnabled(_ on: Bool) throws {
        if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
    }

    /// Registers the app as a login item the first time the setup is completed, so browser extensions
    /// find the bridge running after a reboot without the user opening the app. Only for an installed
    /// copy (an .app under /Applications or ~/Applications); build folders would leave stale login items.
    static func registerByDefaultIfNeeded() {
        let settings = AppSettings.shared
        guard settings.onboardingDone, !settings.loginItemAutoRegistered else { return }
        let path = Bundle.main.bundleURL.path
        guard path.hasSuffix(".app"),
              path.hasPrefix("/Applications/") || path.hasPrefix(NSHomeDirectory() + "/Applications/") else { return }
        settings.loginItemAutoRegistered = true
        if SMAppService.mainApp.status == .notRegistered {
            try? SMAppService.mainApp.register()
        }
    }
}
