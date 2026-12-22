import Foundation

typealias JSON = [String: Any]

enum APIError: LocalizedError, Equatable {
    case server(String)
    case http(Int)
    case badResponse
    case offline
    case noBalance

    var errorDescription: String? {
        switch self {
        case let .server(m): return m
        case let .http(code): return "The server returned an error (HTTP \(code))."
        case .badResponse: return "The server sent a response the app couldn't read."
        case .offline: return "You're offline. Connect to the internet and try again."
        case .noBalance:
            return "Your DataForSEO balance has run out. Add funds at app.dataforseo.com, then pull down to try again."
        }
    }
}

/// Turns raw DataForSEO responses into the app's models. Pure functions, unit tested.
enum DFSParser {
    // MARK: Number helpers (JSON numbers arrive as NSNumber; null/missing -> nil)

    static func num(_ v: Any?) -> Double { numOrNil(v) ?? 0 }

    static func numOrNil(_ v: Any?) -> Double? {
        guard let n = v as? NSNumber, !isBoolean(n) else { return nil }
        let d = n.doubleValue
        return d.isFinite ? d : nil
    }

    private static func isBoolean(_ n: NSNumber) -> Bool {
        #if canImport(Darwin)
        return CFGetTypeID(n) == CFBooleanGetTypeID()
        #else
        return String(cString: n.objCType) == "c" && (n == NSNumber(value: true) || n == NSNumber(value: false))
        #endif
    }

    static func intOrNil(_ v: Any?) -> Int? { numOrNil(v).map { Int($0.rounded()) } }

    // MARK: Envelope

    /// Checks the DataForSEO envelope and returns `tasks[0].result` (an array, possibly empty).
    static func taskResult(from data: Data) throws -> [Any] {
        guard let root = (try? JSONSerialization.jsonObject(with: data)) as? JSON else {
            throw APIError.badResponse
        }
        if let message = root["error"] as? String { throw APIError.server(message) }
        let rootCode = intOrNil(root["status_code"])
        let taskCode = intOrNil((root["tasks"] as? [JSON])?.first?["status_code"])
        if isPaymentCode(rootCode) || isPaymentCode(taskCode) { throw APIError.noBalance }
        guard rootCode == 20000 else {
            throw APIError.server(dfsMessage(root["status_message"], fallback: "request failed"))
        }
        guard let task = (root["tasks"] as? [JSON])?.first else { throw APIError.badResponse }
        guard intOrNil(task["status_code"]) == 20000 else {
            throw APIError.server(dfsMessage(task["status_message"], fallback: "task failed"))
        }
        return task["result"] as? [Any] ?? []
    }

    /// 402xx: payment required / insufficient funds.
    static func isPaymentCode(_ code: Int?) -> Bool {
        guard let code else { return false }
        return (40200..<40300).contains(code)
    }

    private static func dfsMessage(_ raw: Any?, fallback: String) -> String {
        let m = (raw as? String).flatMap { $0.isEmpty ? nil : $0 } ?? fallback
        return "DataForSEO: " + (m.hasSuffix(".") ? m : m + ".")
    }

    private static func first(_ result: [Any]) -> JSON { result.first as? JSON ?? [:] }
    private static func items(_ result: [Any]) -> [JSON] { first(result)["items"] as? [JSON] ?? [] }

    // MARK: Site Explorer

    static func siteOverview(_ result: [Any]) -> SiteOverview {
        let metrics = items(result).first?["metrics"] as? JSON ?? [:]
        let o = metrics["organic"] as? JSON ?? [:]
        let p = metrics["paid"] as? JSON ?? [:]
        func sum(_ keys: [String]) -> Double { keys.reduce(0) { $0 + num(o[$1]) } }
        return SiteOverview(
            organicTraffic: num(o["etv"]),
            organicKeywords: num(o["count"]),
            trafficValue: num(o["estimated_paid_traffic_cost"]),
            paidKeywords: num(p["count"]),
            positions: [
                PositionBucket(label: "1", count: num(o["pos_1"])),
                PositionBucket(label: "2–3", count: num(o["pos_2_3"])),
                PositionBucket(label: "4–10", count: num(o["pos_4_10"])),
                PositionBucket(label: "11–20", count: num(o["pos_11_20"])),
                PositionBucket(label: "21–50", count: sum(["pos_21_30", "pos_31_40", "pos_41_50"])),
                PositionBucket(
                    label: "51–100",
                    count: sum(["pos_51_60", "pos_61_70", "pos_71_80", "pos_81_90", "pos_91_100"])),
            ])
    }

    static func backlinks(_ result: [Any]) -> BacklinkSummary {
        let r = first(result)
        return BacklinkSummary(
            domainRank: Int((num(r["rank"]) / 10).rounded()),  // API rank is 0–1000
            backlinks: num(r["backlinks"]),
            referringDomains: num(r["referring_domains"]),
            spamScore: num(r["backlinks_spam_score"]))
    }

    static func rankedKeywords(_ result: [Any]) -> RankedKeywords {
        let list = items(result).enumerated().map { i, it -> RankedKeyword in
            let kd = it["keyword_data"] as? JSON ?? [:]
            let info = kd["keyword_info"] as? JSON ?? [:]
            let props = kd["keyword_properties"] as? JSON ?? [:]
            let serp = (it["ranked_serp_element"] as? JSON)?["serp_item"] as? JSON ?? [:]
            return RankedKeyword(
                id: i,
                keyword: kd["keyword"] as? String ?? "",
                position: intOrNil(serp["rank_group"]),
                volume: numOrNil(info["search_volume"]),
                difficulty: intOrNil(props["keyword_difficulty"]),
                cpc: numOrNil(info["cpc"]),
                traffic: numOrNil(serp["etv"]),
                url: serp["url"] as? String)
        }
        return RankedKeywords(total: intOrNil(first(result)["total_count"]) ?? 0, items: list)
    }

    static func competitors(_ result: [Any], target: String) -> [Competitor] {
        items(result).compactMap { it -> Competitor? in
            guard let domain = it["domain"] as? String, !domain.isEmpty,
                  Fmt.normalizeDomain(domain) != target else { return nil }
            let organic = (it["full_domain_metrics"] as? JSON)?["organic"] as? JSON ?? [:]
            return Competitor(
                domain: domain,
                commonKeywords: intOrNil(it["intersections"]) ?? 0,
                avgPosition: numOrNil(it["avg_position"]),
                organicTraffic: numOrNil(organic["etv"]),
                organicKeywords: numOrNil(organic["count"]))
        }
        .prefix(10)
        .map { $0 }
    }

    // MARK: Keywords Explorer

    private static let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    private static func idea(_ k: JSON, id: Int) -> KeywordIdea {
        let info = k["keyword_info"] as? JSON ?? [:]
        let props = k["keyword_properties"] as? JSON ?? [:]
        let intent = (k["search_intent_info"] as? JSON)?["main_intent"] as? String
        return KeywordIdea(
            id: id,
            keyword: k["keyword"] as? String ?? "",
            volume: numOrNil(info["search_volume"]),
            difficulty: intOrNil(props["keyword_difficulty"]),
            cpc: numOrNil(info["cpc"]),
            intent: intent)
    }

    static func keywordOverview(_ result: [Any], keyword: String) -> KeywordOverview? {
        guard let k = items(result).first else { return nil }
        let info = k["keyword_info"] as? JSON ?? [:]
        let monthly = (info["monthly_searches"] as? [JSON] ?? [])
            .compactMap { m -> (Int, Int, Double)? in
                guard let y = intOrNil(m["year"]), let mo = intOrNil(m["month"]), (1...12).contains(mo)
                else { return nil }
                return (y, mo, num(m["search_volume"]))
            }
            .sorted { ($0.0, $0.1) < ($1.0, $1.1) }
            .suffix(12)
            .map { t in TrendPoint(month: "\(months[t.1 - 1]) \(String(t.0).suffix(2))", volume: t.2) }
        let base = idea(k, id: 0)
        return KeywordOverview(
            keyword: base.keyword.isEmpty ? keyword : base.keyword,
            volume: base.volume,
            difficulty: base.difficulty,
            cpc: base.cpc,
            competition: numOrNil(info["competition"]),
            intent: base.intent,
            trend: Array(monthly))
    }

    static func matching(_ result: [Any], seed: String) -> IdeaList {
        let list = items(result)
            .filter { ($0["keyword"] as? String) != seed }
            .enumerated()
            .map { idea($1, id: $0) }
        return IdeaList(total: intOrNil(first(result)["total_count"]) ?? 0, items: list)
    }

    static func related(_ result: [Any], seed: String) -> [KeywordIdea] {
        items(result)
            .compactMap { $0["keyword_data"] as? JSON }
            .filter { ($0["keyword"] as? String) != seed }
            .enumerated()
            .map { idea($1, id: $0) }
    }

    static func serp(_ result: [Any]) -> [SerpResult] {
        items(result)
            .filter { $0["type"] as? String == "organic" && $0["url"] is String }
            .prefix(10)
            .map { it in
                let url = it["url"] as! String
                let domain = Fmt.serpDomain(
                    domain: it["domain"] as? String, breadcrumb: it["breadcrumb"] as? String, url: url)
                let isRedirect = url.range(
                    of: "^https?://(www\\.)?google\\.com/goto", options: .regularExpression) != nil
                return SerpResult(
                    position: intOrNil(it["rank_group"]) ?? 0,
                    title: it["title"] as? String ?? url,
                    url: isRedirect ? "https://\(domain)" : url,
                    domain: domain)
            }
    }
}
