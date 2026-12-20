import AppKit

// Draw the PETHS Bulletin pinned note at each target size, in the same colours as the web app.
func draw(_ size: Int, mac: Bool, target: String) throws {
    let cs = CGColorSpaceCreateDeviceRGB()
    let format = mac ? CGImageAlphaInfo.premultipliedLast : .noneSkipLast
    let g = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                      bytesPerRow: 0, space: cs, bitmapInfo: format.rawValue)!
    g.scaleBy(x: CGFloat(size)/1024, y: CGFloat(size)/1024)
    if mac {
        g.addPath(CGPath(roundedRect: CGRect(x: 52, y: 52, width: 920, height: 920),
                         cornerWidth: 208, cornerHeight: 208, transform: nil))
        g.clip()
    }
    let colors = [CGColor(red: 0.24, green: 0.18, blue: 0.43, alpha: 1),
                  CGColor(red: 0.08, green: 0.065, blue: 0.14, alpha: 1)]
    g.drawLinearGradient(CGGradient(colorsSpace: cs, colors: colors as CFArray, locations: [0,1])!,
                         start: CGPoint(x: 280, y: 1024), end: CGPoint(x: 700, y: 0),
                         options: [.drawsBeforeStartLocation,.drawsAfterEndLocation])
    g.translateBy(x: 132, y: 830)
    g.scaleBy(x: 19, y: -19)
    // The mark from the web app (Icon.tsx Logo): a tilted note with a push pin.
    g.saveGState()
    g.translateBy(x: 20, y: 18); g.rotate(by: -8 * .pi / 180); g.translateBy(x: -20, y: -18)
    let note = CGMutablePath()
    note.move(to: CGPoint(x: 11, y: 7.5)); note.addLine(to: CGPoint(x: 29, y: 7.5))
    note.addQuadCurve(to: CGPoint(x: 31.5, y: 10), control: CGPoint(x: 31.5, y: 7.5))
    note.addLine(to: CGPoint(x: 31.5, y: 23.5)); note.addLine(to: CGPoint(x: 25, y: 30))
    note.addLine(to: CGPoint(x: 11, y: 30))
    note.addQuadCurve(to: CGPoint(x: 8.5, y: 27.5), control: CGPoint(x: 8.5, y: 30))
    note.addLine(to: CGPoint(x: 8.5, y: 10))
    note.addQuadCurve(to: CGPoint(x: 11, y: 7.5), control: CGPoint(x: 8.5, y: 7.5))
    note.closeSubpath()
    g.addPath(note); g.setFillColor(CGColor(red: 0.66, green: 0.61, blue: 1, alpha: 1)); g.fillPath()
    g.addLines(between: [CGPoint(x: 31.5, y: 23.5), CGPoint(x: 27, y: 23.5), CGPoint(x: 25, y: 25.5), CGPoint(x: 25, y: 30)])
    g.closePath(); g.setFillColor(CGColor(red: 0.44, green: 0.37, blue: 0.84, alpha: 1)); g.fillPath()
    g.setStrokeColor(CGColor(red: 0.17, green: 0.13, blue: 0.31, alpha: 0.55)); g.setLineWidth(2.4); g.setLineCap(.round)
    g.strokeLineSegments(between: [CGPoint(x: 13.5, y: 16.5), CGPoint(x: 26.5, y: 16.5), CGPoint(x: 13.5, y: 21.5), CGPoint(x: 21.5, y: 21.5)])
    g.restoreGState()
    g.setFillColor(CGColor(red: 1, green: 0.56, blue: 0.64, alpha: 1))
    g.fillEllipse(in: CGRect(x: 14.5, y: 2, width: 10, height: 10))
    g.setFillColor(CGColor(gray: 1, alpha: 0.85))
    g.fillEllipse(in: CGRect(x: 16.4, y: 3.8, width: 3.2, height: 3.2))
    let result = NSBitmapImageRep(cgImage: g.makeImage()!)
    try result.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: target))
}
for size in [16,32,128,256,512] {
    for scale in 1...2 {
        let suffix = scale == 2 ? "@2x" : ""
        try draw(size * scale, mac: true, target: "\(CommandLine.arguments[1])/icon_\(size)x\(size)\(suffix).png")
    }
}
try draw(1024, mac: false, target: CommandLine.arguments[2])
