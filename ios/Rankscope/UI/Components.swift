import SwiftUI

// MARK: - Background

struct AuroraBackground: View {
    var tint: Color = Theme.aurora1
    var secondTint: Color = Theme.aurora2
    @State private var drift = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            ZStack {
                Theme.background
                Circle().fill(tint).frame(width: 380, height: 380)
                    .blur(radius: 90).opacity(0.36)
                    .offset(x: -geo.size.width * 0.38, y: -geo.size.height * 0.38 + (drift ? 24 : 0))
                Circle().fill(secondTint).frame(width: 340, height: 340)
                    .blur(radius: 100).opacity(0.24)
                    .offset(x: geo.size.width * 0.4 + (drift ? -18 : 0), y: geo.size.height * 0.05)
                Circle().fill(Theme.aurora3).frame(width: 300, height: 300)
                    .blur(radius: 110).opacity(0.12)
                    .offset(x: -geo.size.width * 0.1, y: geo.size.height * 0.5)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 7).repeatForever(autoreverses: true)) { drift = true }
        }
    }
}

// MARK: - Surfaces

struct GlassCard: ViewModifier {
    var radius: CGFloat = Theme.radiusCard
    func body(content: Content) -> some View {
        content
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .strokeBorder(Theme.hairline, lineWidth: 1))
    }
}

extension View {
    func glass(radius: CGFloat = Theme.radiusCard) -> some View { modifier(GlassCard(radius: radius)) }
}

struct Eyebrow: View {
    let text: String
    var body: some View {
        Text(text.uppercased())
            .font(.rsEyebrow)
            .tracking(2.6)
            .foregroundStyle(Theme.secondary)
    }
}

struct SectionHeader: View {
    let title: String
    var aside: String? = nil
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.rsSection).accessibilityAddTraits(.isHeader)
            Spacer()
            if let aside { Text(aside).font(.system(size: 14)).foregroundStyle(Theme.tertiary) }
        }
    }
}

struct StatTile: View {
    let label: String
    let value: String
    var suffix: String? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.rsMeta).foregroundStyle(Theme.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Text(value).font(.rsStat).monospacedDigit().minimumScaleFactor(0.6).lineLimit(1)
                if let suffix { Text(suffix).font(.system(size: 15)).foregroundStyle(Theme.tertiary) }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .glass(radius: Theme.radiusTile)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Controls

struct SegmentedPill<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var selection: T

    var body: some View {
        HStack(spacing: 4) {
            ForEach(options.indices, id: \.self) { i in
                let value = options[i].0
                let label = options[i].1
                let on = value == selection
                Button {
                    withAnimation(.snappy(duration: 0.22)) { selection = value }
                } label: {
                    Text(label)
                        .font(.system(size: 16, weight: .semibold))
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: Theme.minTap)
                        .foregroundStyle(on ? Color.black : Color.white.opacity(0.75))
                        .background(on ? Color.white : Color.clear, in: Capsule())
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? [.isSelected] : [])
            }
        }
        .padding(4)
        .background(Theme.surfaceStrong.opacity(0.75), in: Capsule())
        .overlay(Capsule().strokeBorder(Theme.hairline))
        .sensoryFeedback(.selection, trigger: selection)
    }
}

struct CountryChips: View {
    @Binding var selection: Country

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(Countries.all) { c in
                        let on = c == selection
                        Button {
                            selection = c
                            withAnimation { proxy.scrollTo(c.id, anchor: .center) }
                        } label: {
                            Text(c.name)
                                .font(.system(size: 15, weight: .medium))
                                .padding(.horizontal, 18)
                                .frame(minHeight: Theme.minTap)
                                .foregroundStyle(on ? Color.black : Color.white.opacity(0.82))
                                .background(on ? Color.white : Color.white.opacity(0.04), in: Capsule())
                                .overlay(Capsule().strokeBorder(on ? Color.white : Color.white.opacity(0.12)))
                                .contentShape(Capsule())
                        }
                        .buttonStyle(PressScale())
                        .id(c.id)
                        .accessibilityLabel(c.name)
                        .accessibilityAddTraits(on ? [.isSelected] : [])
                    }
                }
                .padding(.horizontal, Theme.gutter)
            }
            .padding(.horizontal, -Theme.gutter)
            .sensoryFeedback(.selection, trigger: selection)
        }
    }
}

struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

struct PrimaryPillStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .semibold))
            .frame(maxWidth: .infinity, minHeight: 56)
            .foregroundStyle(.black)
            .background(Color.white.opacity(enabled ? 1 : 0.45), in: Capsule())
            .shadow(color: .white.opacity(enabled ? 0.25 : 0), radius: 20, y: 10)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

struct CircleIconButton: View {
    let systemName: String
    let label: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 17, weight: .semibold))
                .frame(width: Theme.minTap, height: Theme.minTap)
                .background(Theme.surfaceStrong, in: Circle())
                .overlay(Circle().strokeBorder(Theme.hairline))
        }
        .buttonStyle(PressScale())
        .accessibilityLabel(label)
    }
}

// MARK: - Lists

struct GlassList<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(spacing: 0) { content }
            .glass()
            .clipShape(RoundedRectangle(cornerRadius: Theme.radiusCard, style: .continuous))
    }
}

struct ListRow: View {
    var lead: String? = nil
    var leadIcon: (name: String, color: Color)? = nil
    let title: String
    var meta: String? = nil
    var trail: String? = nil
    var chevron = true
    var showDivider = true

    var body: some View {
        HStack(spacing: 14) {
            if let lead {
                Text(lead)
                    .font(.system(size: 15, weight: .bold)).monospacedDigit()
                    .frame(width: 36, height: 36)
                    .background(Theme.surfaceStrong, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            } else if let leadIcon {
                Image(systemName: leadIcon.name)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(leadIcon.color)
                    .frame(width: 36, height: 36)
                    .background(leadIcon.color.opacity(0.16), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.rsRowTitle).lineLimit(2).multilineTextAlignment(.leading)
                if let meta {
                    Text(meta).font(.rsMeta).foregroundStyle(Theme.secondary).lineLimit(1)
                }
            }
            Spacer(minLength: 8)
            if let trail {
                Text(trail).font(.system(size: 15, weight: .semibold)).monospacedDigit()
            }
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Theme.tertiary)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(minHeight: 64)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) {
            if showDivider { Theme.divider.frame(height: 1) }
        }
        .accessibilityElement(children: .combine)
    }
}

struct ShowMoreButton: View {
    let expanded: Bool
    let total: Int
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(expanded ? "Show fewer" : "Show all \(total)")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Theme.link)
                .frame(maxWidth: .infinity, minHeight: 52)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

// MARK: - States

struct ErrorBanner: View {
    let message: String
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Theme.danger)
            Text(message).font(.system(size: 15)).foregroundStyle(.white.opacity(0.9))
            Spacer(minLength: 0)
        }
        .padding(16)
        .background(Theme.danger.opacity(0.12), in: RoundedRectangle(cornerRadius: Theme.radiusCard, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusCard, style: .continuous).strokeBorder(Theme.danger.opacity(0.3)))
    }
}

struct EmptyNote: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.system(size: 15)).foregroundStyle(Theme.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(18).glass()
    }
}

struct Shimmer: View {
    var height: CGFloat
    var radius: CGFloat = Theme.radiusCard
    @State private var on = false
    var body: some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
            .fill(Color.white.opacity(on ? 0.09 : 0.05))
            .frame(height: height)
            .onAppear {
                withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { on = true }
            }
    }
}

/// Shows a section's data, or its error in place.
struct PartView<T: Codable, Content: View>: View {
    let part: Part<T>
    @ViewBuilder var content: (T) -> Content
    var body: some View {
        switch part {
        case let .ok(v): content(v)
        case let .failed(message): ErrorBanner(message: message)
        }
    }
}
