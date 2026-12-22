import SwiftUI

enum Destination: Hashable {
    case site(domain: String, country: Int)
    case keyword(keyword: String, country: Int)
}

@MainActor
final class AppModel: ObservableObject {
    @Published var path = NavigationPath()
    @Published private(set) var recents: [RecentSearch]

    let service: SEOService
    let cache: ReportCache
    private let recentsStore: RecentsStore

    init(service: SEOService = SEOService(), cache: ReportCache = ReportCache(), recents: RecentsStore = RecentsStore()) {
        self.service = service
        self.cache = cache
        self.recentsStore = recents
        self.recents = recents.load()
    }

    func open(_ d: Destination) { path.append(d) }

    func remember(_ kind: RecentSearch.Kind, _ query: String, _ country: Int) {
        recents = Recents.adding(
            RecentSearch(kind: kind, query: query, countryCode: country, at: Date()), to: recents)
        recentsStore.save(recents)
    }

    func clearRecents() {
        recents = []
        recentsStore.save([])
        cache.clear()
    }

    func loader(for d: Destination) -> ReportLoaderBox {
        switch d {
        case let .site(domain, code):
            let key = ReportCache.key(.site, domain, code)
            return .site(ReportLoader(cache: cache, key: key) { [service] in
                await service.siteReport(domain: domain, country: Countries.byCode(code))
            })
        case let .keyword(keyword, code):
            let key = ReportCache.key(.keyword, keyword, code)
            return .keyword(ReportLoader(cache: cache, key: key) { [service] in
                await service.keywordReport(keyword: keyword, country: Countries.byCode(code))
            })
        }
    }
}

enum ReportLoaderBox {
    case site(ReportLoader<SiteReport>)
    case keyword(ReportLoader<KeywordReport>)
}

enum LoadState<R> {
    case loading
    case loaded(R)
    case failed(String)
}

/// Loads a report: from the on-device cache when fresh, otherwise from the server.
@MainActor
final class ReportLoader<R: Report>: ObservableObject {
    @Published private(set) var state: LoadState<R> = .loading
    @Published private(set) var refreshing = false

    private let cache: ReportCache
    private let key: String
    private let fetch: () async -> R

    init(cache: ReportCache, key: String, fetch: @escaping () async -> R) {
        self.cache = cache
        self.key = key
        self.fetch = fetch
    }

    var report: R? {
        if case let .loaded(r) = state { return r }
        return nil
    }

    func load(force: Bool = false) async {
        if !force, report != nil { return }
        if !force, let cached = cache.read(R.self, key: key), cached.errors.isEmpty {
            state = .loaded(cached)
            return
        }
        if report == nil { state = .loading }
        refreshing = true
        defer { refreshing = false }
        // The request runs in its own task, so leaving the screen or a SwiftUI refresh
        // can't cancel it half-way (that used to surface as "cancelled").
        let fetch = self.fetch
        let fresh = await Task { await fetch() }.value
        if fresh.hasData {
            // Only complete reports are kept; a section that failed is fetched again next time.
            if fresh.errors.isEmpty { cache.write(fresh, key: key) }
            state = .loaded(fresh)
        } else if report == nil {
            state = .failed(fresh.errors.first ?? "Something went wrong. Try again.")
        }
    }
}
