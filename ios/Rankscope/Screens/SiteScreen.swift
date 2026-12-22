import Charts
import SwiftUI

struct SiteScreen: View {
    let domain: String
    let country: Country
    @ObservedObject var loader: ReportLoader<SiteReport>
    @EnvironmentObject private var app: AppModel
    @State private var showAllKeywords = false

    var body: some View {
        ZStack {
            AuroraBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 8) {
                        Eyebrow(text: "Site Explorer · \(country.name)")
                        Text(domain).font(.rsTitle).tracking(-0.8).lineLimit(2).minimumScaleFactor(0.6)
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
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                if let url = URL(string: "https://\(domain)") {
                    Link(destination: url) {
                        Image(systemName: "arrow.up.right.square")
                            .frame(width: Theme.minTap, height: Theme.minTap)
                    }
                    .accessibilityLabel("Open \(domain) in Safari")
                }
            }
        }
        .task { await loader.load() }
        .onChange(of: loader.report?.fetchedAt) { _, _ in
            if loader.report != nil { app.remember(.site, domain, country.code) }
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

    @ViewBuilder private func results(_ r: SiteReport) -> some View {
        let o = r.overview.value
        let b = r.backlinks.value

        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            StatTile(label: "Domain rank", value: b.map { "\($0.domainRank)" } ?? "—", suffix: b == nil ? nil : "/100")
            StatTile(label: "Organic traffic / mo", value: o.map { Fmt.compact($0.organicTraffic) } ?? "—")
            StatTile(label: "Organic keywords", value: o.map { Fmt.full($0.organicKeywords) } ?? "—")
            StatTile(label: "Referring domains", value: b.map { Fmt.compact($0.referringDomains) } ?? "—")
            StatTile(label: "Backlinks", value: b.map { Fmt.compact($0.backlinks) } ?? "—")
            StatTile(label: "Traffic value / mo", value: o.map { Fmt.money($0.trafficValue) } ?? "—")
        }
        if let e = r.overview.error { ErrorBanner(message: e) }
        if let e = r.backlinks.error { ErrorBanner(message: e) }

        if let o, o.organicKeywords > 0 {
            VStack(alignment: .leading, spacing: 4) {
                Text("Keywords by position").font(.rsSection)
                Text("Where its \(Fmt.full(o.organicKeywords)) keywords rank on Google")
                    .font(.system(size: 14)).foregroundStyle(Theme.secondary)
                Chart(o.positions) { p in
                    BarMark(x: .value("Position", p.label), y: .value("Keywords", p.count))
                        .foregroundStyle(Theme.siteAccent)
                        .cornerRadius(6)
                }
                .chartYAxis(.hidden)
                .chartXAxis {
                    AxisMarks { _ in
                        AxisValueLabel().font(.system(size: 13)).foregroundStyle(Theme.secondary)
                    }
                }
                .frame(height: 160)
                .padding(.top, 12)
                .accessibilityLabel("Keywords by Google position")
            }
            .padding(18)
            .glass()
        }

        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Top keywords", aside: "by traffic")
            PartView(part: r.keywords) { k in
                if k.items.isEmpty {
                    EmptyNote(text: "No ranking keywords found for this country.")
                } else {
                    let shown = showAllKeywords ? k.items : Array(k.items.prefix(10))
                    GlassList {
                        ForEach(shown) { row in
                            Button {
                                app.open(.keyword(keyword: row.keyword, country: country.code))
                            } label: {
                                ListRow(
                                    lead: row.position.map { "\($0)" } ?? "—",
                                    title: row.keyword,
                                    meta: Self.meta(row),
                                    trail: row.traffic.map(Fmt.compact) ?? "—",
                                    showDivider: row.id != shown.last?.id || k.items.count > 10)
                            }
                            .buttonStyle(.plain)
                        }
                        if k.items.count > 10 {
                            ShowMoreButton(expanded: showAllKeywords, total: k.items.count) {
                                withAnimation { showAllKeywords.toggle() }
                            }
                        }
                    }
                }
            }
        }

        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(title: "Competitors", aside: "shared keywords")
            PartView(part: r.competitors) { list in
                if list.isEmpty {
                    EmptyNote(text: "No competitors found.")
                } else {
                    GlassList {
                        ForEach(list) { c in
                            Button {
                                app.open(.site(domain: Fmt.normalizeDomain(c.domain), country: country.code))
                            } label: {
                                ListRow(
                                    title: c.domain,
                                    meta: Self.meta(c),
                                    trail: c.organicTraffic.map(Fmt.compact),
                                    showDivider: c.id != list.last?.id)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
    }
}

extension SiteScreen {
    static func meta(_ row: RankedKeyword) -> String {
        var parts: [String] = []
        if let v = row.volume { parts.append("\(Fmt.compact(v)) searches") }
        if let d = row.difficulty { parts.append("KD \(d)") }
        if let c = row.cpc { parts.append(Fmt.cpc(c)) }
        return parts.joined(separator: " · ")
    }

    static func meta(_ c: Competitor) -> String {
        var parts = ["\(Fmt.full(Double(c.commonKeywords))) shared keywords"]
        if let p = c.avgPosition { parts.append(String(format: "avg. pos %.1f", p)) }
        return parts.joined(separator: " · ")
    }
}

struct LoadingSkeleton: View {
    var body: some View {
        VStack(spacing: 10) {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(0..<6, id: \.self) { _ in Shimmer(height: 84, radius: Theme.radiusTile) }
            }
            Shimmer(height: 220).padding(.top, 10)
            Shimmer(height: 360).padding(.top, 10)
        }
        .accessibilityLabel("Loading")
    }
}
