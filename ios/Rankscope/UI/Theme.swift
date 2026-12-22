import SwiftUI

/// Rankscope look, taken from the Omegle reference: near-black canvas, soft aurora glows,
/// hairline glass surfaces, white pill buttons, wide-tracked uppercase eyebrows.
enum Theme {
    static let background = Color(hex: 0x0A0A0B)
    static let raised = Color(hex: 0x141416)
    static let surface = Color.white.opacity(0.05)
    static let surfaceStrong = Color.white.opacity(0.08)
    static let hairline = Color.white.opacity(0.10)
    static let divider = Color.white.opacity(0.07)
    static let text = Color.white
    static let secondary = Color.white.opacity(0.62)
    static let tertiary = Color.white.opacity(0.45)

    static let aurora1 = Color(hex: 0x6E8BFF)
    static let aurora2 = Color(hex: 0xD98BEA)
    static let aurora3 = Color(hex: 0x45D3DE)

    static let siteAccent = Color(hex: 0x8EA4FF)
    static let keywordAccent = Color(hex: 0xE0A6EE)
    static let link = Color(hex: 0xA9BAFF)
    static let danger = Color(hex: 0xFF8A80)

    static let radiusCard: CGFloat = 24
    static let radiusTile: CGFloat = 22
    static let radiusField: CGFloat = 18
    static let gutter: CGFloat = 20
    static let minTap: CGFloat = 44

    static func difficultyColor(_ kd: Int) -> Color {
        switch kd {
        case ..<30: return Color(hex: 0x5BD68A)
        case ..<70: return Color(hex: 0xF5B14C)
        default: return Color(hex: 0xFF7A59)
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255)
    }
}

extension Font {
    static let rsHero = Font.system(size: 38, weight: .bold)
    static let rsTitle = Font.system(size: 34, weight: .bold)
    static let rsSection = Font.system(size: 19, weight: .semibold)
    static let rsBody = Font.system(size: 16)
    static let rsRowTitle = Font.system(size: 16, weight: .semibold)
    static let rsMeta = Font.system(size: 13)
    static let rsEyebrow = Font.system(size: 12, weight: .semibold)
    static let rsStat = Font.system(size: 26, weight: .bold)
}
