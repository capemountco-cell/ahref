import Foundation

// MARK: - Recent searches (UserDefaults)

struct RecentSearch: Codable, Hashable, Identifiable {
    enum Kind: String, Codable { case site, keyword }
    let kind: Kind
    let query: String
    let countryCode: Int
    let at: Date
    var id: String { "\(kind.rawValue)|\(query)|\(countryCode)" }
}

enum Recents {
    static let max = 12

    /// Newest first, one entry per (kind, query, country), capped at `max`.
    static func adding(_ item: RecentSearch, to list: [RecentSearch]) -> [RecentSearch] {
        Array(([item] + list.filter { $0.id != item.id }).prefix(max))
    }
}

final class RecentsStore {
    private let defaults: UserDefaults
    private let key = "rankscope.recents.v1"

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    func load() -> [RecentSearch] {
        guard let data = defaults.data(forKey: key),
              let list = try? JSONDecoder().decode([RecentSearch].self, from: data) else { return [] }
        return list
    }

    func save(_ list: [RecentSearch]) {
        if let data = try? JSONEncoder().encode(list) { defaults.set(data, forKey: key) }
    }
}

// MARK: - Report cache (JSON files in Caches)

/// Keeps every report on the device for 24 hours: reopening a search is instant, works
/// offline, and doesn't spend the DataForSEO balance again.
final class ReportCache {
    static let ttl: TimeInterval = 24 * 60 * 60
    private let dir: URL
    private let fm = FileManager.default

    init(directory: URL? = nil) {
        let base = directory
            ?? fm.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("reports")
        dir = base
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    static func key(_ kind: RecentSearch.Kind, _ query: String, _ country: Int) -> String {
        let safe = query.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? query
        return "\(kind.rawValue)-\(country)-\(safe)"
    }

    private func file(_ key: String) -> URL { dir.appendingPathComponent(key + ".json") }

    func read<R: Report>(_ type: R.Type, key: String, now: Date = Date()) -> R? {
        guard let data = try? Data(contentsOf: file(key)),
              let r = try? JSONDecoder().decode(R.self, from: data),
              now.timeIntervalSince(r.fetchedAt) < Self.ttl else { return nil }
        return r
    }

    func write<R: Report>(_ report: R, key: String) {
        guard let data = try? JSONEncoder().encode(report) else { return }
        try? data.write(to: file(key), options: .atomic)
    }

    func clear() {
        try? fm.removeItem(at: dir)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    }
}
