import AppKit

// Draw the YR Bulletin mountain at each target size, in the same colours as the web app.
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
    func polygon(_ points: [(CGFloat, CGFloat)], _ color: CGColor) {
        g.addLines(between: points.map { CGPoint(x:$0.0, y:$0.1) })
        g.closePath()
        g.setFillColor(color)
        g.fillPath()
    }
    polygon([(20,2),(38,30),(27.5,30),(20,18.5),(12.5,30),(2,30)], CGColor(red:0.66,green:0.59,blue:1,alpha:1))
    polygon([(20,2),(23.4,7.3),(13.5,21.4),(11,16)],CGColor(gray:0.99,alpha:1))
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
