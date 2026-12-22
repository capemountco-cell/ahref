import Foundation

// MARK: - Countries

struct Country: Identifiable, Hashable {
    let code: Int
    let language: String
    let name: String
    let short: String
    var id: Int { code }
}

enum Countries {
    static let all: [Country] = [
        Country(code: 2840, language: "en", name: "United States", short: "US"),
        Country(code: 2826, language: "en", name: "United Kingdom", short: "UK"),
        Country(code: 2124, language: "en", name: "Canada", short: "CA"),
        Country(code: 2036, language: "en", name: "Australia", short: "AU"),
        Country(code: 2276, language: "de", name: "Germany", short: "DE"),
        Country(code: 2250, language: "fr", name: "France", short: "FR"),
        Country(code: 2724, language: "es", name: "Spain", short: "ES"),
        Country(code: 2356, language: "en", name: "India", short: "IN"),
    ]
    static let `default` = all[0]

    static func byCode(_ code: Int) -> Country {
        all.first { $0.code == code } ?? Countries.default
    }
}

// MARK: - One section of a report: data or the reason it failed

enum Part<T: Codable>: Codable {
    case ok(T)
    case failed(String)

    var value: T? {
        if case let .ok(v) = self { return v }
        return nil
    }

    var error: String? {
        if case let .failed(e) = self { return e }
        return nil
    }
}

// MARK: - Site Explorer

struct PositionBucket: Codable, Equatable, Identifiable {
    let label: String
    let count: Double
    var id: String { label }
}

struct SiteOverview: Codable, Equatable {
    let organicTraffic: Double
    let organicKeywords: Double
    let trafficValue: Double
    let paidKeywords: Double
    let positions: [PositionBucket]
}

struct BacklinkSummary: Codable, Equatable {
    let domainRank: Int
    let backlinks: Double
    let referringDomains: Double
    let spamScore: Double
}

struct RankedKeyword: Codable, Equatable, Identifiable {
    let id: Int
    let keyword: String
    let position: Int?
    let volume: Double?
    let difficulty: Int?
    let cpc: Double?
    let traffic: Double?
    let url: String?
}

struct RankedKeywords: Codable, Equatable {
    let total: Int
    let items: [RankedKeyword]
}

struct Competitor: Codable, Equatable, Identifiable {
    let domain: String
    let commonKeywords: Int
    let avgPosition: Double?
    let organicTraffic: Double?
    let organicKeywords: Double?
    var id: String { domain }
}

struct SiteReport: Codable {
    let domain: String
    let countryCode: Int
    let fetchedAt: Date
    let overview: Part<SiteOverview>
    let backlinks: Part<BacklinkSummary>
    let keywords: Part<RankedKeywords>
    let competitors: Part<[Competitor]>
}

// MARK: - Keywords Explorer

struct TrendPoint: Codable, Equatable, Identifiable {
    let month: String
    let volume: Double
    var id: String { month }
}

struct KeywordOverview: Codable, Equatable {
    let keyword: String
    let volume: Double?
    let difficulty: Int?
    let cpc: Double?
    let competition: Double?
    let intent: String?
    let trend: [TrendPoint]
}

struct KeywordIdea: Codable, Equatable, Identifiable {
    let id: Int
    let keyword: String
    let volume: Double?
    let difficulty: Int?
    let cpc: Double?
    let intent: String?
}

struct IdeaList: Codable, Equatable {
    let total: Int
    let items: [KeywordIdea]
}

struct SerpResult: Codable, Equatable, Identifiable {
    let position: Int
    let title: String
    let url: String
    let domain: String
    var id: Int { position }
}

struct KeywordReport: Codable {
    let keyword: String
    let countryCode: Int
    let fetchedAt: Date
    let overview: Part<KeywordOverview?>
    let matching: Part<IdeaList>
    let related: Part<[KeywordIdea]>
    let serp: Part<[SerpResult]>
}

// MARK: - Shared report behaviour

protocol Report: Codable {
    var fetchedAt: Date { get }
    /// Errors from every section, in display order.
    var errors: [String] { get }
    /// True when at least one section loaded.
    var hasData: Bool { get }
}

extension SiteReport: Report {
    var errors: [String] {
        [overview.error, backlinks.error, keywords.error, competitors.error].compactMap { $0 }
    }
    var hasData: Bool { errors.count < 4 }
}

extension KeywordReport: Report {
    var errors: [String] {
        [overview.error, matching.error, related.error, serp.error].compactMap { $0 }
    }
    var hasData: Bool { errors.count < 4 }
}
