import SwiftUI

struct SearchScreen: View {
    enum Mode: Hashable { case site, keyword }

    @EnvironmentObject private var app: AppModel
    @AppStorage("rankscope.mode") private var modeRaw = "site"
    @AppStorage("rankscope.country") private var countryCode = Countries.default.code
    @State private var query = ""
    @State private var error: String?
    @FocusState private var focused: Bool

    private var mode: Binding<Mode> {
        Binding(get: { modeRaw == "keyword" ? .keyword : .site },
                set: { modeRaw = $0 == .keyword ? "keyword" : "site"; error = nil })
    }
    private var country: Binding<Country> {
        Binding(get: { Countries.byCode(countryCode) }, set: { countryCode = $0.code })
    }
    private var isSite: Bool { mode.wrappedValue == .site }

    var body: some View {
        ZStack {
            AuroraBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    hero
                    SegmentedPill(options: [(Mode.site, "Website"), (Mode.keyword, "Keyword")], selection: mode)
                    form
                    if !app.recents.isEmpty { recentList }
                }
                .padding(.horizontal, Theme.gutter)
                .padding(.bottom, 32)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var header: some View {
        HStack {
            Text("RANKSCOPE")
                .font(.system(size: 17, weight: .black))
                .tracking(-0.3)
                .foregroundStyle(.black)
                .padding(.horizontal, 9).padding(.vertical, 6)
                .background(Color.white)
                .accessibilityLabel("Rankscope")
                .accessibilityAddTraits(.isHeader)
            Spacer()
        }
        .frame(minHeight: Theme.minTap)
        .padding(.top, 8)
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow(text: isSite ? "Site Explorer · Free" : "Keywords Explorer · Free")
            (Text(isSite ? "See how any site ranks " : "Find keywords worth ")
                + Text(isSite ? "on Google." : "ranking for.").foregroundColor(Theme.secondary))
                .font(.rsHero)
                .tracking(-0.8)
                .fixedSize(horizontal: false, vertical: true)
            Text(isSite
                 ? "Traffic, keywords, backlinks and competitors for any domain."
                 : "Search volume, difficulty, ideas and today's Google top 10.")
                .font(.rsBody)
                .foregroundStyle(.white.opacity(0.72))
                .lineSpacing(3)
        }
        .padding(.top, 12)
        .animation(.easeInOut(duration: 0.2), value: isSite)
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundStyle(Theme.secondary)
                TextField("", text: $query, prompt: Text(isSite ? "example.com" : "running shoes")
                    .foregroundColor(Theme.tertiary))
                    .font(.system(size: 17))
                    .keyboardType(isSite ? .URL : .default)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.search)
                    .focused($focused)
                    .onSubmit(explore)
                    .accessibilityLabel(isSite ? "Website domain" : "Keyword")
                if !query.isEmpty {
                    Button { query = "" } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(Theme.tertiary)
                            .frame(width: Theme.minTap, height: Theme.minTap)
                    }
                    .accessibilityLabel("Clear")
                    .padding(.trailing, -12)
                }
            }
            .padding(.horizontal, 18)
            .frame(height: 56)
            .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: Theme.radiusField, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.radiusField, style: .continuous)
                    .strokeBorder(focused ? Color.white.opacity(0.35) : Color.white.opacity(0.12)))
            .contentShape(Rectangle())
            .onTapGesture { focused = true }

            CountryChips(selection: country)

            if let error {
                Text(error).font(.system(size: 14)).foregroundStyle(Theme.danger)
            }

            Button("Explore", action: explore)
                .buttonStyle(PrimaryPillStyle())
                .disabled(query.trimmingCharacters(in: .whitespaces).isEmpty)
                .padding(.top, 4)
        }
    }

    private var recentList: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Eyebrow(text: "Recent")
                Spacer()
                Button("Clear") { withAnimation { app.clearRecents() } }
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(Theme.secondary)
                    .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
            }
            GlassList {
                ForEach(Array(app.recents.enumerated()), id: \.element.id) { i, r in
                    Button {
                        countryCode = r.countryCode
                        app.open(r.kind == .site
                                 ? .site(domain: r.query, country: r.countryCode)
                                 : .keyword(keyword: r.query, country: r.countryCode))
                    } label: {
                        ListRow(
                            leadIcon: Self.icon(for: r.kind),
                            title: r.query,
                            trail: Countries.byCode(r.countryCode).short,
                            showDivider: i < app.recents.count - 1)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(.top, 4)
    }

    static func icon(for kind: RecentSearch.Kind) -> (name: String, color: Color) {
        kind == .site ? ("globe", Theme.link) : ("text.alignleft", Color(hex: 0xE8B6F2))
    }

    private func explore() {
        error = nil
        if isSite {
            let d = Fmt.normalizeDomain(query)
            guard Fmt.isValidDomain(d) else {
                error = "Enter a valid domain, like example.com"
                return
            }
            query = d
            focused = false
            app.open(.site(domain: d, country: countryCode))
        } else {
            let k = Fmt.normalizeKeyword(query)
            guard !k.isEmpty else { return }
            guard k.count <= 80 else {
                error = "Keep the keyword under 80 characters."
                return
            }
            focused = false
            app.open(.keyword(keyword: k, country: countryCode))
        }
    }
}
