//
//  Theme.swift
//  versed
//

import SwiftUI
import AppKit

enum Theme {
    /// Window and sidebar background.
    static let canvas = Color(hex: 0xE9E9D8)
    /// The rounded sheet that holds the content.
    static let panel = Color(hex: 0xFFFFF2)
    static let ink = Color(hex: 0x1A1A1A)
    static let inkSecondary = ink.opacity(0.7)
    static let inkMuted = ink.opacity(0.62)
    static let accent = PrimaryColor.tone500
    /// Dark olive for marks and numbers, where lime is too light to read on cream.
    static let strong = PrimaryColor.tone900
}

extension Font {
    private static let displayFamily = "Instrument Serif"
    private static let hasDisplayFamily = NSFontManager.shared.availableFontFamilies.contains(displayFamily)

    /// Serif for titles and large numbers. Uses the system serif if Instrument Serif isn't bundled.
    static func display(_ size: CGFloat) -> Font {
        hasDisplayFamily
            ? .custom(displayFamily, size: size)
            : .system(size: size, design: .serif)
    }
}

struct PillButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.hg(14, weight: .semibold))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 16)
            .padding(.vertical, 9)
            .background(Theme.accent, in: Capsule())
            .contentShape(Capsule())
            .opacity(configuration.isPressed ? 0.7 : 1)
            .pointerStyle(.link)
    }
}
