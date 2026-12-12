import SwiftUI
import AppKit
import UniformTypeIdentifiers

extension Notification.Name {
    static let showAddSheet = Notification.Name("dm.showAddSheet")
}

enum SidebarItem: Hashable {
    case all
    case category(FileCategory)
    case finished
    case unfinished
}

struct ContentView: View {
    @EnvironmentObject var store: DownloadStore
    @EnvironmentObject var settings: AppSettings
    @EnvironmentObject var server: ServerController
    @State private var showAdd = false
    @State private var sidebar: SidebarItem? = .all
    @State private var selection = Set<UUID>()
    @State private var search = ""
    @State private var sortOrder = [KeyPathComparator(\DownloadItem.createdAt, order: .reverse)]
    @State private var showCategories = true
    @State private var showOnboarding = false
    @State private var convertNotice: String? = nil

    private var filtered: [DownloadItem] {
        var list = store.items
        switch sidebar ?? .all {
        case .all: break
        case .category(let c): list = list.filter { $0.category == c }
        case .finished: list = list.filter { $0.isFinished }
        case .unfinished: list = list.filter { !$0.isFinished }
        }
        if !search.isEmpty {
            list = list.filter {
                $0.fileName.localizedCaseInsensitiveContains(search) || $0.url.absoluteString.localizedCaseInsensitiveContains(search)
            }
        }
        return list.sorted(using: sortOrder)
    }

    private let oerEmerald = Color(red: 0.06, green: 0.72, blue: 0.50)
    private let oerMint = Color(red: 0.20, green: 0.85, blue: 0.62)

    var body: some View {
        NavigationSplitView {
            sidebarView
        } detail: {
            VStack(spacing: 0) {
                oerHeaderBanner
                Divider()
                if filtered.isEmpty { emptyState } else { table }
                Divider()
                statusBar
            }
        }
        .navigationTitle("OER Download Manager")
        .tint(oerEmerald)
        .frame(minWidth: 880, minHeight: 520)
        .searchable(text: $search, placement: .toolbar, prompt: settings.L("Listede ara", "Search in the list"))
        .toolbar { toolbarContent }
        .sheet(isPresented: $showAdd) { AddDownloadView() }
        .sheet(isPresented: $showOnboarding) { OnboardingView() }
        .alert(settings.L("Hızlı Dönüştürme", "Quick Convert"), isPresented: Binding(
            get: { convertNotice != nil },
            set: { if !$0 { convertNotice = nil } }
        )) {
            Button(settings.L("Tamam", "OK")) { convertNotice = nil }
        } message: {
            Text(convertNotice ?? "")
        }
        .onAppear { if !settings.onboardingDone { showOnboarding = true } }
        .onReceive(NotificationCenter.default.publisher(for: .showAddSheet)) { _ in showAdd = true }
        .onDrop(of: [.url, .plainText], isTargeted: nil, perform: handleDrop)
        .focusable()
        .onDeleteCommand { selection.forEach { store.remove($0) }; selection.removeAll() }
        .onPasteCommand(of: [.url, .plainText, .utf8PlainText]) { providers in
            for p in providers {
                if p.canLoadObject(ofClass: String.self) {
                    _ = p.loadObject(ofClass: String.self) { text, _ in
                        guard let text else { return }
                        DispatchQueue.main.async { ClipboardWatcher.shared.handlePaste(text: text) }
                    }
                } else if p.canLoadObject(ofClass: URL.self) {
                    _ = p.loadObject(ofClass: URL.self) { url, _ in
                        guard let url else { return }
                        DispatchQueue.main.async { ClipboardWatcher.shared.handlePaste(text: url.absoluteString) }
                    }
                }
            }
        }
    }

    // MARK: OER Emerald Studio Header (Responsive — Daraltınca Asla Bozulmaz)

    private var oerHeaderBanner: some View {
        ViewThatFits(in: .horizontal) {
            // 1) Geniş ekran düzeni
            HStack(spacing: 12) {
                brandBlock(showSubtitle: true, compactTitle: false)
                Spacer(minLength: 8)
                HStack(spacing: 8) {
                    statPill(title: settings.L("Aktif", "Active"), value: "\(store.activeCount)", icon: "bolt.fill", accent: oerEmerald)
                    statPill(title: settings.L("Hız", "Speed"), value: store.totalSpeed > 0 ? Fmt.speed(store.totalSpeed) : "0 KB/s", icon: "gauge.with.dots.needle.67percent", accent: oerMint)
                    statPill(title: settings.L("Biten", "Done"), value: "\(store.items.filter { $0.isFinished }.count)", icon: "checkmark.seal.fill", accent: oerEmerald)
                }
                langToggleButton
                newDownloadButton(compact: false)
            }

            // 2) Orta genişlik düzeni (kompakt tek satır istatistik)
            HStack(spacing: 10) {
                brandBlock(showSubtitle: false, compactTitle: false)
                Spacer(minLength: 6)
                compactStatBar
                langToggleButton
                newDownloadButton(compact: false)
            }

            // 3) Dar pencere düzeni (yalnızca temel kontroller, sıfır taşma)
            HStack(spacing: 8) {
                brandBlock(showSubtitle: false, compactTitle: true)
                Spacer(minLength: 4)
                langToggleButton
                newDownloadButton(compact: true)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
        .background(
            LinearGradient(
                colors: [oerEmerald.opacity(0.11), Color.clear],
                startPoint: .leading,
                endPoint: .trailing
            )
        )
    }

    private func brandBlock(showSubtitle: Bool, compactTitle: Bool) -> some View {
        HStack(spacing: 9) {
            ZStack {
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(LinearGradient(colors: [oerMint, oerEmerald], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 32, height: 32)
                Image(systemName: "arrow.down.to.line.compact")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
            }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 5) {
                    Text(compactTitle ? "OER DM" : "OER Download Manager")
                        .font(.system(size: 13.5, weight: .bold))
                        .lineLimit(1)
                    Text("v1.0")
                        .font(.system(size: 9.5, weight: .semibold))
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1.5)
                        .background(oerEmerald.opacity(0.18))
                        .foregroundStyle(oerEmerald)
                        .clipShape(Capsule())
                        .lineLimit(1)
                }
                if showSubtitle {
                    HStack(spacing: 5) {
                        Circle().fill(server.running ? oerEmerald : .orange).frame(width: 6, height: 6)
                        Text(server.running ? settings.L("Tarayıcı Köprüsü Aktif · 10+ Platform", "Browser Bridge Active · 10+ Platforms") : settings.L("Köprü hazırlanıyor...", "Starting bridge..."))
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
            }
        }
        .fixedSize(horizontal: true, vertical: false)
    }

    private var compactStatBar: some View {
        HStack(spacing: 8) {
            Label("\(store.activeCount)", systemImage: "bolt.fill")
                .foregroundStyle(oerEmerald)
            Text("·").foregroundStyle(.tertiary)
            Text(store.totalSpeed > 0 ? Fmt.speed(store.totalSpeed) : "0 KB/s")
                .monospacedDigit()
            Text("·").foregroundStyle(.tertiary)
            Label("\(store.items.filter { $0.isFinished }.count)", systemImage: "checkmark.seal.fill")
                .foregroundStyle(oerEmerald)
        }
        .font(.system(size: 11, weight: .semibold))
        .lineLimit(1)
        .fixedSize(horizontal: true, vertical: false)
        .padding(.horizontal, 9)
        .padding(.vertical, 5)
        .background(Color.primary.opacity(0.05))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(oerEmerald.opacity(0.22), lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private var langToggleButton: some View {
        Button {
            settings.appLanguage = settings.isTurkish ? "en" : "tr"
        } label: {
            HStack(spacing: 4) {
                Image(systemName: "globe")
                    .font(.system(size: 11, weight: .semibold))
                Text(settings.isTurkish ? "TR → EN" : "EN → TR")
                    .font(.system(size: 11, weight: .bold))
                    .lineLimit(1)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
        }
        .buttonStyle(.bordered)
        .fixedSize(horizontal: true, vertical: false)
        .help(settings.L("Tek tıkla İngilizce'ye geç", "Switch to Turkish in one click"))
    }

    private func newDownloadButton(compact: Bool) -> some View {
        Button { showAdd = true } label: {
            Label(compact ? settings.L("Ekle", "Add") : settings.L("Yeni İndirme", "New Download"), systemImage: "plus.circle.fill")
                .font(.system(size: 12, weight: .semibold))
                .lineLimit(1)
                .padding(.horizontal, 9)
                .padding(.vertical, 5)
        }
        .buttonStyle(.borderedProminent)
        .tint(oerEmerald)
        .fixedSize(horizontal: true, vertical: false)
    }

    private func statPill(title: String, value: String, icon: String, accent: Color) -> some View {
        HStack(spacing: 6) {
            Image(systemName: icon)
                .font(.caption)
                .foregroundStyle(accent)
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.system(size: 9, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
                Text(value).font(.system(size: 11, weight: .semibold)).monospacedDigit().lineLimit(1)
            }
        }
        .fixedSize(horizontal: true, vertical: false)
        .padding(.horizontal, 9)
        .padding(.vertical, 5)
        .background(Color.primary.opacity(0.05))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(accent.opacity(0.24), lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    // MARK: Sidebar

    private var sidebarView: some View {
        List(selection: $sidebar) {
            Section(settings.L("Kütüphane", "Library")) {
                DisclosureGroup(isExpanded: $showCategories) {
                    ForEach(FileCategory.allCases) { c in
                        Label(c.displayLabel(isTurkish: settings.isTurkish), systemImage: c.symbol)
                            .badge(count(for: .category(c)))
                            .tag(SidebarItem.category(c))
                    }
                } label: {
                    Label(settings.L("Tümü", "All"), systemImage: "tray.full.fill").font(.headline)
                        .badge(count(for: .all)).tag(SidebarItem.all)
                }
            }
            Section(settings.L("Durum", "Status")) {
                Label(settings.L("Tamamlananlar", "Finished"), systemImage: "checkmark.circle.fill").font(.headline)
                    .badge(count(for: .finished)).tag(SidebarItem.finished)
                Label(settings.L("Devam Edenler", "Unfinished"), systemImage: "clock.arrow.circlepath").font(.headline)
                    .badge(count(for: .unfinished)).tag(SidebarItem.unfinished)
            }
        }
        .listStyle(.sidebar)
        .tint(oerEmerald)
        .navigationSplitViewColumnWidth(min: 190, ideal: 215, max: 280)
    }

    private func count(for item: SidebarItem) -> Int {
        switch item {
        case .all: return store.items.count
        case .category(let c): return store.items.filter { $0.category == c }.count
        case .finished: return store.items.filter { $0.isFinished }.count
        case .unfinished: return store.items.filter { !$0.isFinished }.count
        }
    }

    // MARK: Toolbar

    @ToolbarContentBuilder
    private var toolbarContent: some ToolbarContent {
        ToolbarItemGroup(placement: .primaryAction) {
            Button { showAdd = true } label: { Label(settings.L("URL Ekle", "Add URL"), systemImage: "link.badge.plus") }
                .help(settings.L("URL ile indirme ekle (⌘N)", "Add a download by URL (⌘N)"))
            Button { AppDelegate.openTorrentFile() } label: { Label("Torrent", image: "Torrent") }
                .help(settings.L("Torrent dosyası aç (⌘O)", "Open a torrent file (⌘O)"))
                .accessibilityLabel(settings.L("Torrent Dosyası Aç…", "Open Torrent File…"))
            Button { store.resumeAll() } label: { Label(settings.L("Başlat", "Start Queue"), systemImage: "play") }
                .help(settings.L("Duraklatılan ve başarısız indirmeleri sürdür", "Resume paused and failed downloads"))
            Button { store.pauseAll() } label: { Label(settings.L("Durdur", "Stop All"), systemImage: "stop") }
                .help(settings.L("Tüm indirmeleri duraklat", "Pause all downloads"))
            Button { store.clearFinished() } label: { Label(settings.L("Temizle", "Clear Finished"), systemImage: "trash") }
                .help(settings.L("Tamamlanan ve iptal edilenleri listeden temizle", "Remove completed and cancelled items from the list"))
            if #available(macOS 14.0, *) {
                SettingsLink { Label(settings.L("Ayarlar", "Settings"), systemImage: "gearshape") }
                    .help(settings.L("Ayarlar (⌘,)", "Settings (⌘,)"))
            } else {
                Button { openSettings() } label: { Label(settings.L("Ayarlar", "Settings"), systemImage: "gearshape") }
                    .help(settings.L("Ayarlar (⌘,)", "Settings (⌘,)"))
            }
        }
    }

    private func openSettings() {
        NSApp.sendAction(Selector(("showSettingsWindow:")), to: nil, from: nil)
    }

    // MARK: Table

    private var table: some View {
        Table(filtered, selection: $selection, sortOrder: $sortOrder) {
            TableColumn(settings.L("Ad", "Name"), value: \.fileName) { item in
                HStack(spacing: 10) {
                    Image(systemName: item.category.symbol)
                        .font(.title3)
                        .foregroundStyle(.secondary)
                        .frame(width: 22)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.fileName).lineLimit(1).truncationMode(.middle)
                        Text(item.category.displayLabel(isTurkish: settings.isTurkish)).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 3)
            }
            .width(min: 200, ideal: 290)

            TableColumn(settings.L("Boyut", "Size"), value: \.totalBytes) { item in
                Text(item.totalBytes > 0 ? Fmt.size(item.totalBytes) : (item.receivedBytes > 0 ? Fmt.size(item.receivedBytes) : "—"))
                    .monospacedDigit()
            }
            .width(min: 80, ideal: 95)

            TableColumn(settings.L("Durum", "Status"), value: \.state.rawValue) { item in
                StatusCell(item: item)
            }
            .width(min: 140, ideal: 170)

            TableColumn(settings.L("Hız", "Speed"), value: \.speed) { item in
                Text(item.state == .downloading && item.speed > 0 ? Fmt.speed(item.speed) : "")
                    .monospacedDigit()
            }
            .width(min: 80, ideal: 95)

            TableColumn(settings.L("Kalan Süre", "Time Left")) { item in
                Text(item.state == .downloading ? (item.eta.map { Fmt.duration($0) } ?? "") : "")
                    .monospacedDigit()
            }
            .width(min: 80, ideal: 95)

            TableColumn(settings.L("Tarih", "Date Added"), value: \.createdAt) { item in
                Text(item.createdAt, format: .relative(presentation: .named))
                    .foregroundStyle(.secondary)
            }
            .width(min: 90, ideal: 120)
        }
        .contextMenu(forSelectionType: UUID.self) { ids in
            contextMenu(for: ids)
        } primaryAction: { ids in
            for id in ids { DetailWindowManager.shared.show(id: id, store: store) }
        }
    }

    @ViewBuilder
    private func contextMenu(for ids: Set<UUID>) -> some View {
        let items = store.items.filter { ids.contains($0.id) }
        if items.isEmpty {
            Button("Add URL…") { showAdd = true }
        } else {
            Button("Open Download Window") { ids.forEach { DetailWindowManager.shared.show(id: $0, store: store) } }
            Divider()
            if items.contains(where: { $0.state == .queued }) {
                Button("Start Download") { ids.forEach { store.start($0) } }
            }
            if items.contains(where: { $0.state.isActive || $0.state == .queued }) {
                Button("Pause") { ids.forEach { store.pause($0) } }
                Button("Cancel") { ids.forEach { store.cancel($0) } }
            }
            if items.contains(where: { [.paused, .failed, .cancelled].contains($0.state) }) {
                Button("Resume / Retry") { ids.forEach { store.resume($0) } }
            }
            if items.contains(where: { $0.kind == .file && $0.state == .failed }) {
                Button("Download in Browser") {
                    items.filter { $0.kind == .file && $0.state == .failed }.forEach { store.handOffToBrowser($0.id) }
                    selection.subtract(ids)
                }
            }
            if items.count == 1, let item = items.first {
                Divider()
                Button("Copy URL") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(item.url.absoluteString, forType: .string)
                }
                if item.state == .completed {
                    Button(settings.L("Aç", "Open")) { store.open(item) }
                    Button(settings.L("Finder'da Göster", "Show in Finder")) { store.revealInFinder(item) }
                    if let path = item.finalPath, !path.isEmpty {
                        Menu(settings.L("Hızlı Dönüştür (FFmpeg)", "Quick Convert (FFmpeg)")) {
                            Button(settings.L("MP3 Ses (320 kbps)", "MP3 Audio (320 kbps)")) { runQuickConvert(path: path, format: "mp3") }
                            Button(settings.L("WAV Kayıpsız Kurgu Sesi", "WAV Lossless Edit Audio")) { runQuickConvert(path: path, format: "wav") }
                            Button(settings.L("M4A Ses (AAC)", "M4A Audio (AAC)")) { runQuickConvert(path: path, format: "m4a") }
                            Divider()
                            Button(settings.L("Kurguya Hazır MP4 (H.264)", "Edit-Ready MP4 (H.264)")) { runQuickConvert(path: path, format: "mp4_edit") }
                        }
                    }
                }
            }
            Divider()
            Button("Remove from List") { ids.forEach { store.remove($0) }; selection.subtract(ids) }
            if items.contains(where: { $0.state == .completed }) {
                Button("Move File to Trash and Remove", role: .destructive) {
                    ids.forEach { store.remove($0, deleteFile: true) }
                    selection.subtract(ids)
                }
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 18) {
            ZStack {
                Circle()
                    .fill(oerEmerald.opacity(0.14))
                    .frame(width: 82, height: 82)
                Image(systemName: "arrow.down.circle.fill")
                    .font(.system(size: 46))
                    .foregroundStyle(LinearGradient(colors: [oerMint, oerEmerald], startPoint: .top, endPoint: .bottom))
            }
            if search.isEmpty {
                VStack(spacing: 6) {
                    Text(settings.L("OER Download Manager Hazır", "OER Download Manager Ready")).font(.title2.bold())
                    Text(settings.L("YouTube, Instagram veya herhangi bir indirme bağlantısını buraya bırakın ya da ⌘N ile ekleyin.", "Drop a YouTube, Instagram, or direct download link here, or press ⌘N to add one."))
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: 420)
                }
                HStack(spacing: 10) {
                    featureBadge(icon: "play.rectangle.fill", text: "YouTube 4K / MP3 / .SRT")
                    featureBadge(icon: "camera.aperture", text: settings.L("Instagram Reels & Profil", "Instagram Reels & Profile"))
                    featureBadge(icon: "bolt.horizontal.fill", text: settings.L("16x Parçalı & Torrent", "16x Multi-Part & Torrent"))
                }
                Button { showAdd = true } label: {
                    Label(settings.L("İlk İndirmeyi Başlat (⌘N)", "Start First Download (⌘N)"), systemImage: "plus.circle.fill")
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                }
                .buttonStyle(.borderedProminent)
                .tint(oerEmerald)
            } else {
                Text(settings.L("Aramanızla eşleşen indirme bulunamadı", "No matching downloads found")).font(.title3)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func featureBadge(icon: String, text: String) -> some View {
        HStack(spacing: 6) {
            Image(systemName: icon).foregroundStyle(oerEmerald)
            Text(text).font(.caption.weight(.medium))
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(oerEmerald.opacity(0.08))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(oerEmerald.opacity(0.25), lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private var statusBar: some View {
        HStack(spacing: 16) {
            Circle().fill(server.running ? Color.green : Color.red).frame(width: 8, height: 8)
            if server.running {
                Text(settings.L("Tarayıcı köprüsü aktif (Port 48219)", "Browser bridge is running (Port 48219)")).font(.caption).foregroundStyle(.secondary)
            } else {
                Text(server.statusText).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Label("\(store.items.filter { !$0.isFinished }.count)", systemImage: "list.bullet")
                .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                .help("Unfinished downloads")
            Label(Fmt.speed(store.totalSpeed), systemImage: "icloud.and.arrow.down")
                .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                .help("Total download speed")
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
    }

    private func runQuickConvert(path: String, format: String) {
        let inputURL = URL(fileURLWithPath: path)
        VideoDownloader.quickConvert(inputURL: inputURL, format: format) { result in
            switch result {
            case .success(let outURL):
                NSWorkspace.shared.activateFileViewerSelecting([outURL])
                convertNotice = settings.L(
                    "Dönüştürme tamamlandı: \(outURL.lastPathComponent)",
                    "Conversion complete: \(outURL.lastPathComponent)"
                )
            case .failure(let err):
                convertNotice = err.localizedDescription
            }
        }
    }

    private func handleDrop(_ providers: [NSItemProvider]) -> Bool {
        for p in providers {
            if p.canLoadObject(ofClass: URL.self) {
                _ = p.loadObject(ofClass: URL.self) { url, _ in
                    guard let url else { return }
                    DispatchQueue.main.async { store.addURLs(url.absoluteString, kind: .file) }
                }
            } else if p.canLoadObject(ofClass: String.self) {
                _ = p.loadObject(ofClass: String.self) { text, _ in
                    guard let text else { return }
                    DispatchQueue.main.async { store.addURLs(text, kind: .file) }
                }
            }
        }
        return true
    }
}

/// Status column: percentage + state text + thin progress bar.
struct StatusCell: View {
    let item: DownloadItem

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(text).lineLimit(1).foregroundStyle(item.state == .failed ? .red : .primary)
            if showsBar {
                SegmentBar(segments: item.segments, total: item.totalBytes, fallback: item.progress, tint: tint)
                    .frame(height: 5)
                    .frame(maxWidth: 160)
            }
        }
        .padding(.vertical, 2)
    }

    private var showsBar: Bool {
        [.downloading, .paused, .probing].contains(item.state) || (item.state == .queued && item.receivedBytes > 0)
    }

    private var text: String {
        switch item.state {
        case .completed: return String(localized: "Completed")
        case .queued: return String(localized: "Added")
        case .failed: return String(localized: "Error: \(item.errorMessage ?? "")")
        case .downloading, .paused, .probing:
            let pct = item.totalBytes > 0 ? "\(Int(item.progress * 100))% " : ""
            if (item.kind == .video || item.kind == .instagram), item.state == .downloading, !item.stage.isEmpty { return pct + item.stage }
            return pct + item.state.label
        case .cancelled: return String(localized: "Cancelled")
        }
    }

    private var tint: Color {
        switch item.state {
        case .paused: return .orange
        case .failed: return .red
        default: return .accentColor
        }
    }
}

/// Bar showing how much of each segment has been received.
struct SegmentBar: View {
    let segments: [SegmentInfo]
    let total: Int64
    let fallback: Double
    var tint: Color = .accentColor

    var body: some View {
        Canvas { ctx, size in
            let bg = Path(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: size.height / 2)
            ctx.fill(bg, with: .color(.gray.opacity(0.25)))
            ctx.clip(to: bg)
            if segments.isEmpty || total <= 0 {
                ctx.fill(Path(CGRect(x: 0, y: 0, width: size.width * fallback, height: size.height)), with: .color(tint))
            } else {
                for s in segments where s.received > 0 {
                    let x = CGFloat(s.start) / CGFloat(total) * size.width
                    let w = CGFloat(s.received) / CGFloat(total) * size.width
                    ctx.fill(Path(CGRect(x: x, y: 0, width: max(w, 1), height: size.height)), with: .color(tint))
                }
                for s in segments.dropFirst() {
                    let x = CGFloat(s.start) / CGFloat(total) * size.width
                    ctx.fill(Path(CGRect(x: x, y: 0, width: 1, height: size.height)), with: .color(.white.opacity(0.6)))
                }
            }
        }
        .frame(height: 7)
    }
}
