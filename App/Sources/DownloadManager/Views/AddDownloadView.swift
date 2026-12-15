import SwiftUI
import AppKit
import UniformTypeIdentifiers

struct AddDownloadView: View {
    @EnvironmentObject var store: DownloadStore
    @EnvironmentObject var settings: AppSettings
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var asVideo = false
    @State private var segments = 0
    @State private var importError: String?

    // Instagram & Addoncrop YouTube Studio options
    @State private var instagramMode = "auto"
    @State private var ytAction = "video"       // video | mp3 | wav | m4a | srt | thumbnail
    @State private var ytQuality = 1080         // 0=best, 2160, 1440, 1080, 720
    @State private var includeSubtitles = false
    @State private var subtitleLangs = "tr,en"
    @State private var downloadPlaylist = false
    @State private var playlistItems = ""
    @State private var trimStart = ""
    @State private var trimEnd = ""

    private var firstTrimmedURL: URL? {
        let first = text.split(whereSeparator: \.isNewline).first?.trimmingCharacters(in: .whitespaces) ?? ""
        return URL(string: first)
    }

    private var isInstagramURL: Bool {
        guard let u = firstTrimmedURL else { return false }
        return InstagramDownloader.isInstagram(u)
    }

    private var isYouTubeURL: Bool {
        guard let u = firstTrimmedURL else { return false }
        return VideoDownloader.isYouTube(u)
    }

    private var isPlaylistURL: Bool {
        let lower = text.lowercased()
        return lower.contains("list=") || lower.contains("/playlist")
    }

    private var invalidLinks: Bool {
        text.split(whereSeparator: \.isNewline).contains { line in
            guard let url = URL(string: line.trimmingCharacters(in: .whitespaces)) else { return true }
            return !TorrentDownloader.accepts(url)
        }
    }

    private var invalidTrimRange: Bool {
        let s = trimStart.trimmingCharacters(in: .whitespaces)
        let e = trimEnd.trimmingCharacters(in: .whitespaces)
        guard !s.isEmpty, !e.isEmpty else { return false }
        guard let startSec = VideoDownloader.timestampToSeconds(s),
              let endSec = VideoDownloader.timestampToSeconds(e) else { return true }
        return startSec >= endSec
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Yeni İndirme").font(.title2.bold())
                Spacer()
                if isInstagramURL {
                    Label("Instagram", systemImage: "camera.aperture")
                        .font(.caption.bold())
                        .foregroundStyle(.pink)
                } else if isYouTubeURL {
                    Label(isPlaylistURL ? "YouTube Playlist" : "YouTube Studio", systemImage: "play.rectangle.fill")
                        .font(.caption.bold())
                        .foregroundStyle(.red)
                }
            }

            Text("Her satıra bir HTTP(S), Instagram, YouTube, Playlist veya magnet bağlantısı yapıştırın.")
                .foregroundStyle(.secondary).font(.callout)

            TextEditor(text: $text)
                .font(.system(.body, design: .monospaced))
                .frame(height: 88)
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(.quaternary))
                .onChange(of: text) { _ in
                    if isInstagramURL {
                        asVideo = true
                        if let u = firstTrimmedURL {
                            instagramMode = InstagramDownloader.detectMode(for: u)
                        }
                    } else if isYouTubeURL {
                        asVideo = true
                        downloadPlaylist = isPlaylistURL
                    } else if let u = firstTrimmedURL, ClipboardWatcher.looksLikeVideoPage(u) {
                        asVideo = true
                    }
                }

            if invalidLinks {
                Text("Geçerli HTTP(S) bağlantıları veya BitTorrent v1 magnet linkleri girin.")
                    .font(.caption).foregroundStyle(.red)
            }

            // Instagram 4-Mode Picker
            if isInstagramURL {
                GroupBox("Instagram İndirme Modu") {
                    VStack(alignment: .leading, spacing: 8) {
                        Picker("Mod", selection: $instagramMode) {
                            Text("Otomatik").tag("auto")
                            Text("Reels / Video").tag("reel")
                            Text("Fotoğraf / Carousel").tag("post")
                            Text("Hikaye / Öne Çıkan").tag("stories")
                            Text("Tüm Profil").tag("profile")
                        }
                        .pickerStyle(.segmented)
                        .labelsHidden()
                        Text("Hikaye, Öne Çıkanlar ve gizli hesaplar için Ayarlar → Site Girişi'nden Instagram'a giriş yapın.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(4)
                }
            } else if isYouTubeURL || asVideo {
                // Addoncrop-Style YouTube & Video Studio Options
                GroupBox("YouTube & Video Stüdyo Seçenekleri") {
                    VStack(alignment: .leading, spacing: 10) {
                        Picker("İşlem", selection: $ytAction) {
                            Text("Video (MP4)").tag("video")
                            Text("Müzik (MP3)").tag("mp3")
                            Text("Ses (WAV)").tag("wav")
                            Text("Ses (M4A)").tag("m4a")
                            Text("Altyazı (.SRT)").tag("srt")
                            Text("Kapak (HD JPG)").tag("thumbnail")
                        }
                        .pickerStyle(.segmented)
                        .labelsHidden()

                        if ytAction == "video" {
                            HStack {
                                Picker("Kalite", selection: $ytQuality) {
                                    Text("En Yüksek").tag(0)
                                    Text("4K (2160p)").tag(2160)
                                    Text("2K (1440p)").tag(1440)
                                    Text("Full HD (1080p)").tag(1080)
                                    Text("HD (720p)").tag(720)
                                }
                                .frame(width: 210)

                                Toggle("Altyazıyı (.srt) da indir", isOn: $includeSubtitles)
                            }
                        }

                        if ytAction == "srt" || includeSubtitles {
                            HStack {
                                Text("Altyazı Dilleri:").font(.caption)
                                TextField("tr,en", text: $subtitleLangs)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(width: 120)
                            }
                        }

                        if ytAction == "video" || ytAction == "mp3" || ytAction == "wav" || ytAction == "m4a" {
                            HStack(spacing: 8) {
                                Text(settings.L("Aralık Seç (Trim):", "Time Range (Trim):")).font(.caption.bold())
                                TextField("01:15", text: $trimStart)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(width: 82)
                                Text("–")
                                TextField("02:45", text: $trimEnd)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(width: 82)
                                Text(settings.L("DD:SN veya boş = tamamı", "MM:SS or empty = full")).font(.caption).foregroundStyle(.secondary)
                            }
                            if invalidTrimRange {
                                Text(settings.L("Başlangıç süresi bitiş süresinden küçük olmalıdır.", "Start time must be earlier than end time."))
                                    .font(.caption).foregroundStyle(.red)
                            }
                        }

                        if isPlaylistURL {
                            HStack {
                                Toggle("Tüm Playlist'i İndir", isOn: $downloadPlaylist)
                                if downloadPlaylist {
                                    TextField("Seçili sıra (örn. 1-5,8)", text: $playlistItems)
                                        .textFieldStyle(.roundedBorder)
                                        .frame(width: 165)
                                }
                            }
                        }
                    }
                    .padding(6)
                }
            }

            HStack {
                Button("Torrent Dosyası Aç…") {
                    let panel = NSOpenPanel()
                    panel.allowedContentTypes = [UTType(filenameExtension: "torrent") ?? .data]
                    panel.allowsMultipleSelection = false
                    panel.canChooseDirectories = false
                    if panel.runModal() == .OK, let url = panel.url {
                        do {
                            _ = try store.importTorrent(url)
                            dismiss()
                        } catch {
                            importError = error.localizedDescription
                        }
                    }
                }
                if !isInstagramURL {
                    Toggle("Video / Medya olarak indir (yt-dlp)", isOn: $asVideo)
                }
            }

            if !asVideo && !isInstagramURL {
                Stepper(value: $segments, in: 0...16) {
                    if segments == 0 {
                        Text("Bağlantı sayısı: varsayılan (\(settings.segmentCount))")
                    } else {
                        Text("Bağlantı sayısı: \(segments)")
                    }
                }
            }

            HStack {
                Button("Panodan Yapıştır") {
                    if let s = NSPasteboard.general.string(forType: .string) { text = s }
                }
                Spacer()
                Button("Vazgeç") { dismiss() }.keyboardShortcut(.cancelAction)
                Button("İndir") {
                    submitDownloads()
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
                .disabled(invalidLinks || invalidTrimRange || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(20)
        .frame(width: 580)
        .alert("Torrent dosyası açılamadı", isPresented: Binding(
            get: { importError != nil },
            set: { if !$0 { importError = nil } }
        )) {
            Button("Tamam") { importError = nil }
        } message: {
            Text(importError ?? "")
        }
        .onAppear {
            subtitleLangs = settings.subtitleLanguages
            if let s = NSPasteboard.general.string(forType: .string)?.trimmingCharacters(in: .whitespacesAndNewlines),
               (s.hasPrefix("http") || s.lowercased().hasPrefix("magnet:")), !s.contains("\n") {
                text = s
            }
        }
    }

    private func submitDownloads() {
        var opts = MediaDownloadOptions()
        opts.instagramMode = instagramMode
        opts.downloadPlaylist = downloadPlaylist
        opts.playlistItems = playlistItems.trimmingCharacters(in: .whitespaces).isEmpty ? nil : playlistItems
        opts.subtitleLangs = subtitleLangs.trimmingCharacters(in: .whitespaces).isEmpty ? "tr,en" : subtitleLangs
        opts.embedSubtitles = includeSubtitles
        opts.trimStart = trimStart.trimmingCharacters(in: .whitespaces).isEmpty ? nil : trimStart
        opts.trimEnd = trimEnd.trimmingCharacters(in: .whitespaces).isEmpty ? nil : trimEnd

        switch ytAction {
        case "mp3", "wav", "m4a":
            opts.audioFormat = ytAction
        case "srt":
            opts.subtitlesOnly = true
        case "thumbnail":
            opts.thumbnailOnly = true
        default:
            if ytQuality > 0 { opts.maxHeight = ytQuality }
        }

        for line in text.split(whereSeparator: \.isNewline) {
            let s = line.trimmingCharacters(in: .whitespaces)
            guard let url = URL(string: s), TorrentDownloader.accepts(url) else { continue }
            var req = NewDownloadRequest(url: url)
            if InstagramDownloader.isInstagram(url) {
                req.kind = .instagram
                req.mediaOptions = opts
            } else if asVideo || VideoDownloader.isYouTube(url) {
                req.kind = .video
                req.mediaOptions = opts
            } else {
                req.kind = .file
                req.segments = segments == 0 ? nil : segments
            }
            store.add(req)
        }
    }
}
