import Charts
import SwiftUI

struct KeywordScreen: View {
    enum IdeaTab: Hashable { case matching, related }

    let keyword: String
    let country: Country
    @ObservedObject var loader: ReportLoader<KeywordReport>
    @EnvironmentObject private var app: AppModel
    @State private var tab: IdeaTab = .matching
    @State private var showAllIdeas = false

    var body: some View {
        ZStack {
            AuroraBackground(tint: Theme.aurora2, secondTint: Theme.aurora1)
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 8) {
                        Eyebrow(text: "Keywords Explorer · \(country.name)")
                        Text(keyword).font(.rsTitle).tracking(-0.8).fixedSize(horizontal: false, vertical: true)
                        if let r = loader.report {
                            Text(loader.refreshing ? "Updating…" : "Updated \(Fmt.ago(r.fetchedAt))")
                                .font(.rsMeta).foregroundStyle(Theme.tertiary)
                        }
                    }
                    content
                }
                .padding(.horizontal, Theme.gutter)
                .padding(.top, 8)
                .padding(.bottom, 40)
            }
            .refreshable { await loader.load(force: true) }
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(.hidden, for: .navigationBar)
        .task { await loader.load() }
        .onChange(of: loader.report?.fetchedAt) { _, _ in
            if loader.report != nil { app.remember(.keyword, keyword, country.code) }
        }
    }

    @ViewBuilder private var content: some View {
        switch loader.state {
        case .loading:
            LoadingSkeleton()
        case let .failed(message):
            VStack(spacing: 14) {
                ErrorBanner(message: message)
                Button("Try again") { Task { await loader.load(force: true) } }
                    .buttonStyle(PrimaryPillStyle())
            }
        case let .loaded(r):
            results(r)
        }
    }

    @ViewBuilder private func results(_ r: KeywordReport) -> some View {
        PartView(part: r.overview) { overview in
            if let o = overview {
                overviewBlock(o)
            } else {
                EmptyNote(text: "No search data for this keyword in this country yet.")
            }
        }

        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Keyword ideas", aside: "tap to explore")
            SegmentedPill(
                options: [(IdeaTab.matching, matchingLabel(r)), (IdeaTab.related, "Related")],
                selection: $tab)
            .onChange(of: tab) { _, _ in showAllIdeas = false }
            switch tab {
            case .matching:
                PartView(part: r.matching) { m in ideaList(m.items) }
            case .related:
                PartView(part: r.related) { ideas in ideaList(ideas) }
            }
        }

        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Google top 10", aside: "tap a site")
            PartView(part: r.serp) { rows in
                if rows.isEmpty {
                    EmptyNote(text: "No organic results found.")
                } else {
                    GlassList {
                        ForEach(rows) { s in
                            Button {
                                app.open(.site(domain: Fmt.normalizeDomain(s.domain), country: country.code))
                            } label: {
                                ListRow(lead: "\(s.position)", title: s.title, meta: s.domain,
                                        showDivider: s.id != rows.last?.id)
                            }
                            .buttonStyle(.plain)
                            .contextMenu {
                                if let url = URL(string: s.url) {
                                    Link(destination: url) { Label("Open page", systemImage: "safari") }
                                    ShareLink(item: url)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    private func matchingLabel(_ r: KeywordReport) -> String {
        if let total = r.matching.value?.total, total > 0 { return "Matching · \(Fmt.compact(Double(total)))" }
        return "Matching"
    }

    @ViewBuilder private func overviewBlock(_ o: KeywordOverview) -> some View {
        HStack(spacing: 18) {
            DifficultyRing(value: o.difficulty)
            VStack(alignment: .leading, spacing: 4) {
                Text("Keyword difficulty").font(.rsMeta).foregroundStyle(Theme.secondary)
                Text(o.difficulty.map(Fmt.difficultyLabel) ?? "Unknown").font(.system(size: 22, weight: .bold))
                if let c = o.competition {
                    Text("Google Ads competition \(Int((c * 100).rounded()))%")
                        .font(.system(size: 14)).foregroundStyle(.white.opacity(0.7))
                }
            }
            Spacer(minLength: 0)
        }
        .padding(18)
        .glass()
        .accessibilityElement(children: .combine)

        HStack(spacing: 10) {
            StatTile(label: "Volume", value: o.volume.map(Fmt.compact) ?? "—")
            StatTile(label: "CPC", value: o.cpc.map(Fmt.cpc) ?? "—")
            StatTile(label: "Intent", value: Fmt.intentLabel(o.intent) ?? "—")
                .frame(minWidth: 140)
        }

        if !o.trend.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Text("Search trend").font(.rsSection)
                Text("Monthly Google searches, last 12 months")
                    .font(.system(size: 14)).foregroundStyle(Theme.secondary)
                Chart(o.trend) { p in
                    BarMark(x: .value("Month", p.month), y: .value("Searches", p.volume))
                        .foregroundStyle(Theme.keywordAccent)
                        .cornerRadius(4)
                }
                .chartYAxis(.hidden)
                .chartXAxis {
                    AxisMarks(values: [o.trend.first!.month, o.trend.last!.month]) { _ in
                        AxisValueLabel().font(.system(size: 13)).foregroundStyle(Theme.secondary)
                    }
                }
                .frame(height: 140)
                .padding(.top, 12)
                .accessibilityLabel("Monthly search volume trend")
            }
            .padding(18)
            .glass()
        }
    }

    @ViewBuilder private func ideaList(_ ideas: [KeywordIdea]) -> some View {
        if ideas.isEmpty {
            EmptyNote(text: "No keyword ideas found.")
        } else {
            let shown = showAllIdeas ? ideas : Array(ideas.prefix(10))
            GlassList {
                ForEach(shown) { idea in
                    Button {
                        app.open(.keyword(keyword: idea.keyword, country: country.code))
                    } label: {
                        ListRow(
                            title: idea.keyword,
                            meta: Self.meta(idea),
                            trail: idea.volume.map(Fmt.compact) ?? "—",
                            showDivider: idea.id != shown.last?.id || ideas.count > 10)
                    }
                    .buttonStyle(.plain)
                }
                if ideas.count > 10 {
                    ShowMoreButton(expanded: showAllIdeas, total: ideas.count) {
                        withAnimation { showAllIdeas.toggle() }
                    }
                }
            }
        }
    }
}

extension KeywordScreen {
    static func meta(_ idea: KeywordIdea) -> String {
        var parts = [idea.difficulty.map { "KD \($0)" } ?? "KD —"]
        if let c = idea.cpc { parts.append(Fmt.cpc(c)) }
        if let i = Fmt.intentLabel(idea.intent) { parts.append(i) }
        return parts.joined(separator: " · ")
    }
}

struct DifficultyRing: View {
    let value: Int?
    var body: some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.1), lineWidth: 9)
            if let v = value {
                Circle()
                    .trim(from: 0, to: CGFloat(v) / 100)
                    .stroke(Theme.difficultyColor(v), style: StrokeStyle(lineWidth: 9, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
            VStack(spacing: 0) {
                Text(value.map { "\($0)" } ?? "—").font(.system(size: 24, weight: .bold)).monospacedDigit()
                Text("/100").font(.system(size: 11)).foregroundStyle(Theme.secondary)
            }
        }
        .frame(width: 80, height: 80)
        .accessibilityLabel(value.map { "Difficulty \($0) out of 100" } ?? "Difficulty unknown")
    }
}
