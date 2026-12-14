import SwiftUI
import AppKit

/// İndirme tamamlandığında ekranın sağ üstünde beliren, dosyayı tek tıkla açma ve klasörde gösterme penceresi.
final class CompletionPopupManager: NSObject, NSWindowDelegate {
    static let shared = CompletionPopupManager()

    private var windows: [UUID: NSWindow] = [:]
    private var order: [UUID] = []

    func show(item: DownloadItem, store: DownloadStore) {
        let id = item.id
        if let existing = windows[id] {
            existing.orderFrontRegardless()
            return
        }

        let folderPath: String
        if let fp = item.finalPath {
            let url = URL(fileURLWithPath: fp)
            var isDir: ObjCBool = false
            if FileManager.default.fileExists(atPath: fp, isDirectory: &isDir), isDir.boolValue {
                folderPath = fp
            } else {
                folderPath = url.deletingLastPathComponent().path
            }
        } else {
            folderPath = store.destinationDirectory(for: item).path
        }

        let view = CompletionPopupView(
            item: item,
            folderPath: folderPath,
            onOpen: { [weak self, weak store] in
                store?.open(item)
                self?.close(id: id)
            },
            onReveal: { [weak self, weak store] in
                store?.revealInFinder(item)
                self?.close(id: id)
            },
            onClose: { [weak self] in
                self?.close(id: id)
            }
        )
        .environmentObject(store.settings)

        let hosting = NSHostingController(rootView: view)
        let size = NSSize(width: 420, height: 186)

        let win = NSWindow(
            contentRect: NSRect(origin: .zero, size: size),
            styleMask: [.titled, .closable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        win.contentViewController = hosting
        win.titleVisibility = .hidden
        win.titlebarAppearsTransparent = true
        win.isMovableByWindowBackground = true
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        win.standardWindowButton(.miniaturizeButton)?.isHidden = true
        win.standardWindowButton(.zoomButton)?.isHidden = true
        win.delegate = self

        let slot = order.count % 4
        if let screen = NSScreen.main ?? NSScreen.screens.first {
            let vf = screen.visibleFrame
            let margin: CGFloat = 18
            let stackOffset = CGFloat(slot) * 28
            let x = vf.maxX - size.width - margin - stackOffset
            let y = vf.maxY - size.height - margin - stackOffset
            win.setFrameOrigin(NSPoint(x: max(vf.minX + margin, x), y: max(vf.minY + margin, y)))
        } else {
            win.center()
        }

        windows[id] = win
        order.append(id)
        win.orderFrontRegardless()
    }

    func close(id: UUID) {
        guard let win = windows.removeValue(forKey: id) else { return }
        order.removeAll { $0 == id }
        win.delegate = nil
        win.orderOut(nil)
    }

    func windowWillClose(_ notification: Notification) {
        guard let win = notification.object as? NSWindow,
              let id = windows.first(where: { $0.value === win })?.key else { return }
        windows.removeValue(forKey: id)
        order.removeAll { $0 == id }
    }
}

private struct CompletionPopupView: View {
    @EnvironmentObject var settings: AppSettings

    let item: DownloadItem
    let folderPath: String
    let onOpen: () -> Void
    let onReveal: () -> Void
    let onClose: () -> Void

    private var abbreviatedFolder: String {
        (folderPath as NSString).abbreviatingWithTildeInPath
    }

    private var canOpenDirectly: Bool {
        guard let fp = item.finalPath else { return false }
        return FileManager.default.fileExists(atPath: fp)
    }

    private var formattedSize: String? {
        let bytes = item.totalBytes > 0 ? item.totalBytes : item.receivedBytes
        return bytes > 0 ? Fmt.size(bytes) : nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                ZStack {
                    Circle()
                        .fill(
                            LinearGradient(
                                colors: [settings.accentTheme.secondary, settings.accentTheme.primary],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .frame(width: 40, height: 40)
                    Image(systemName: "checkmark")
                        .font(.system(size: 18, weight: .bold))
                        .foregroundStyle(.white)
                }

                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text(settings.L("İndirme Tamamlandı", "Download Complete"))
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(settings.accentTheme.primary)
                        if let sz = formattedSize {
                            Text("•")
                                .foregroundStyle(.secondary)
                            Text(sz)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }

                    Text(item.fileName)
                        .font(.system(size: 14, weight: .semibold))
                        .lineLimit(2)
                        .truncationMode(.middle)
                        .fixedSize(horizontal: false, vertical: true)

                    HStack(spacing: 4) {
                        Image(systemName: "folder")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                        Text(abbreviatedFolder)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                    .help(folderPath)
                }
                Spacer(minLength: 0)
            }

            Divider()

            HStack(spacing: 8) {
                Button(action: onOpen) {
                    Label(settings.L("Dosyayı Aç", "Open File"), systemImage: "arrow.up.forward.app")
                        .font(.system(size: 12, weight: .semibold))
                }
                .buttonStyle(.borderedProminent)
                .tint(settings.accentTheme.primary)
                .disabled(!canOpenDirectly)
                .keyboardShortcut(.defaultAction)

                Button(action: onReveal) {
                    Label(settings.L("Klasörde Göster", "Show in Finder"), systemImage: "folder")
                        .font(.system(size: 12, weight: .medium))
                }
                .buttonStyle(.bordered)

                Spacer()

                Button(settings.L("Kapat", "Close"), action: onClose)
                    .buttonStyle(.bordered)
                    .keyboardShortcut(.cancelAction)
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 28)
        .padding(.bottom, 16)
        .frame(width: 420)
        .tint(settings.accentTheme.primary)
        .preferredColorScheme(settings.appearanceMode.colorScheme)
    }
}
