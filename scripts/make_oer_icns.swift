import AppKit
import Foundation

// Pure Swift OER Download Manager — Emerald Green Studio Icon Generator (.icns + extension PNGs)

func renderIconImage(size: Int) -> NSImage {
    let img = NSImage(size: NSSize(width: size, height: size))
    img.lockFocus()

    let rect = NSRect(x: 0, y: 0, width: size, height: size)
    let s = CGFloat(size)
    let insetRect = rect.insetBy(dx: s * 0.035, dy: s * 0.035)
    let corner = s * 0.23

    // Background rich emerald-to-forest gradient squircle
    let bgPath = NSBezierPath(roundedRect: insetRect, xRadius: corner, yRadius: corner)
    let bgGrad = NSGradient(colors: [
        NSColor(calibratedRed: 0.07, green: 0.78, blue: 0.51, alpha: 1.0), // vibrant emerald
        NSColor(calibratedRed: 0.03, green: 0.52, blue: 0.36, alpha: 1.0), // deep jade
        NSColor(calibratedRed: 0.02, green: 0.25, blue: 0.19, alpha: 1.0)  // dark pine
    ])
    bgGrad?.draw(in: bgPath, angle: -55)

    // Subtle luminous top sheen
    NSGraphicsContext.saveGraphicsState()
    bgPath.addClip()
    let sheenRect = NSRect(x: s * 0.05, y: s * 0.55, width: s * 0.9, height: s * 0.5)
    let sheenPath = NSBezierPath(ovalIn: sheenRect)
    let sheenGrad = NSGradient(colors: [
        NSColor(calibratedRed: 0.65, green: 1.0, blue: 0.85, alpha: 0.28),
        NSColor(calibratedRed: 0.65, green: 1.0, blue: 0.85, alpha: 0.0)
    ])
    sheenGrad?.draw(in: sheenPath, angle: -90)
    NSGraphicsContext.restoreGraphicsState()

    // Crisp mint-glass border rim
    NSColor(calibratedRed: 0.72, green: 1.0, blue: 0.88, alpha: 0.35).setStroke()
    bgPath.lineWidth = max(1.0, s * 0.018)
    bgPath.stroke()

    let center = NSPoint(x: s * 0.5, y: s * 0.51)

    // Subtle dark-emerald inner badge circle for strong contrast
    let badgeRadius = s * 0.34
    let badgeRect = NSRect(x: center.x - badgeRadius, y: center.y - badgeRadius, width: badgeRadius * 2, height: badgeRadius * 2)
    let badgePath = NSBezierPath(ovalIn: badgeRect)
    NSColor(calibratedRed: 0.01, green: 0.16, blue: 0.12, alpha: 0.38).setFill()
    badgePath.fill()

    // Orbital mint speed arc around the badge
    let arcPath = NSBezierPath()
    arcPath.appendArc(withCenter: center, radius: badgeRadius, startAngle: 40, endAngle: 320, clockwise: false)
    arcPath.lineWidth = max(1.5, s * 0.042)
    arcPath.lineCapStyle = .round
    NSColor(calibratedRed: 0.68, green: 1.0, blue: 0.86, alpha: 0.85).setStroke()
    arcPath.stroke()

    // Bold crisp white downward arrow
    let arrow = NSBezierPath()
    let shaftW = s * 0.105
    let arrowTop = s * 0.71
    let arrowMid = s * 0.47
    let arrowBottom = s * 0.33
    let headHalf = s * 0.175

    arrow.move(to: NSPoint(x: center.x - shaftW / 2, y: arrowTop))
    arrow.line(to: NSPoint(x: center.x + shaftW / 2, y: arrowTop))
    arrow.line(to: NSPoint(x: center.x + shaftW / 2, y: arrowMid))
    arrow.line(to: NSPoint(x: center.x + headHalf, y: arrowMid))
    arrow.line(to: NSPoint(x: center.x, y: arrowBottom))
    arrow.line(to: NSPoint(x: center.x - headHalf, y: arrowMid))
    arrow.line(to: NSPoint(x: center.x - shaftW / 2, y: arrowMid))
    arrow.close()
    NSColor(calibratedWhite: 1.0, alpha: 0.98).setFill()
    arrow.fill()

    // Sleek rounded base tray bar under the arrow
    let trayW = s * 0.34
    let trayH = max(2.0, s * 0.055)
    let trayRect = NSRect(x: center.x - trayW / 2, y: s * 0.245, width: trayW, height: trayH)
    let trayPath = NSBezierPath(roundedRect: trayRect, xRadius: trayH / 2, yRadius: trayH / 2)
    NSColor(calibratedRed: 0.75, green: 1.0, blue: 0.89, alpha: 0.96).setFill()
    trayPath.fill()

    img.unlockFocus()
    return img
}

func pngData(for image: NSImage, size: Int) -> Data? {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .calibratedRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: size, height: size)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    image.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])
}

func appendUInt32BE(_ data: inout Data, _ value: UInt32) {
    var be = value.bigEndian
    withUnsafeBytes(of: &be) { data.append(contentsOf: $0) }
}

func buildICNS(outputPath: String) {
    let entries: [(String, Int)] = [
        ("icp4", 16),
        ("icp5", 32),
        ("icp6", 64),
        ("ic07", 128),
        ("ic08", 256),
        ("ic09", 512),
        ("ic10", 1024)
    ]

    var body = Data()
    for (fourCC, size) in entries {
        let img = renderIconImage(size: size)
        guard let png = pngData(for: img, size: size) else { continue }
        body.append(contentsOf: fourCC.utf8)
        appendUInt32BE(&body, UInt32(8 + png.count))
        body.append(png)
    }

    var icns = Data("icns".utf8)
    appendUInt32BE(&icns, UInt32(8 + body.count))
    icns.append(body)

    try? icns.write(to: URL(fileURLWithPath: outputPath))
}

let args = CommandLine.arguments
if args.count >= 2 {
    buildICNS(outputPath: args[1])
}
if args.count >= 3 {
    let iconDir = args[2]
    try? FileManager.default.createDirectory(atPath: iconDir, withIntermediateDirectories: true)
    for sz in [16, 48, 96, 128] {
        if let data = pngData(for: renderIconImage(size: sz), size: sz) {
            try? data.write(to: URL(fileURLWithPath: "\(iconDir)/icon\(sz).png"))
        }
    }
}
