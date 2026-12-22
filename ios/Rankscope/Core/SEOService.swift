import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Sends one DataForSEO task through the server endpoint and returns the raw response body.
protocol DFSTransport {
    func send(path: String, task: JSON) async throws -> Data
}

/// The ahref-dataforseo Supabase Edge Function (fillsign project). It holds the DataForSEO
/// login in Supabase Vault, so no secret ever ships in the app. The anon key below is a
/// public "publishable" key by design; it only lets the app call the function.
struct ProxyTransport: DFSTransport {
    static let endpoint = URL(string: "https://qxicmbqqyedtggaowvrr.supabase.co/functions/v1/ahref-dataforseo")!
    static let anonKey =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4aWNtYnFxeWVkdGdnYW93dnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxNTM1MDAsImV4cCI6MjEwOTcyOTUwMH0.-Maqm6RtG8nLqHyNa1OPo1kE5yQbgYOwlYatvZsHeV0"

    var session: URLSession = .shared

    func send(path: String, task: JSON) async throws -> Data {
        var req = URLRequest(url: Self.endpoint, timeoutInterval: 90)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(Self.anonKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(Self.anonKey)", forHTTPHeaderField: "Authorization")
        let payload: JSON = ["path": path, "body": [task]]
        req.httpBody = try JSONSerialization.data(withJSONObject: payload)

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: req)
        } catch let e as URLError where [.notConnectedToInternet, .networkConnectionLost, .dataNotAllowed].contains(e.code) {
            throw APIError.offline
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if (200..<300).contains(status) { return data }
        if status == 401 {
            throw APIError.server("DataForSEO rejected the API login stored in Supabase Vault.")
        }
        if status == 402 { throw APIError.noBalance }
        if let body = (try? JSONSerialization.jsonObject(with: data)) as? JSON {
            if let message = body["error"] as? String { throw APIError.server(message) }
            // A DataForSEO envelope: let the parser pick the most specific message
            // (the task's, not the top-level "Ok.").
            if body["tasks"] != nil || body["status_code"] != nil { _ = try DFSParser.taskResult(from: data) }
        }
        throw APIError.http(status)
    }
}

/// Builds full reports. Each section is fetched in parallel and fails on its own, so one
/// broken endpoint never blanks the whole screen.
struct SEOService {
    var transport: DFSTransport = ProxyTransport()

    private func call(_ path: String, _ task: JSON) async throws -> [Any] {
        try DFSParser.taskResult(from: await transport.send(path: path, task: task))
    }

    /// Runs one section. A dropped or timed-out request is retried once before it counts
    /// as failed, and system errors get a readable message instead of e.g. "cancelled".
    private static func part<T>(_ op: () async throws -> T) async -> Part<T> {
        for attempt in 0..<2 {
            do { return .ok(try await op()) } catch {
                if attempt == 0, isTransient(error), !Task.isCancelled { continue }
                return .failed(message(for: error))
            }
        }
        return .failed("Something went wrong. Pull down to try again.")
    }

    static func isTransient(_ error: Error) -> Bool {
        if error is CancellationError { return true }
        if let e = error as? URLError {
            return [.cancelled, .timedOut, .networkConnectionLost, .cannotConnectToHost].contains(e.code)
        }
        if case let APIError.http(code)? = error as? APIError { return code >= 500 }
        return false
    }

    static func message(for error: Error) -> String {
        if let api = error as? APIError { return api.errorDescription ?? "Request failed." }
        if error is CancellationError { return "The request was interrupted. Pull down to try again." }
        if let e = error as? URLError {
            switch e.code {
            case .cancelled: return "The request was interrupted. Pull down to try again."
            case .timedOut: return "The data service took too long to answer. Pull down to try again."
            default: return "Couldn't reach the data service. Pull down to try again."
            }
        }
        return (error as? LocalizedError)?.errorDescription ?? "Request failed. Pull down to try again."
    }

    private static func geo(_ c: Country) -> JSON {
        ["location_code": c.code, "language_code": c.language]
    }

    func siteReport(domain: String, country: Country) async -> SiteReport {
        let g = Self.geo(country)
        func with(_ extra: JSON) -> JSON { g.merging(extra) { _, new in new } }

        async let overview = Self.part {
            DFSParser.siteOverview(try await call(
                "dataforseo_labs/google/domain_rank_overview/live", with(["target": domain])))
        }
        async let backlinks = Self.part {
            DFSParser.backlinks(try await call(
                "backlinks/summary/live", ["target": domain, "include_subdomains": true]))
        }
        async let keywords = Self.part {
            DFSParser.rankedKeywords(try await call(
                "dataforseo_labs/google/ranked_keywords/live",
                with(["target": domain, "limit": 50, "order_by": ["ranked_serp_element.serp_item.etv,desc"]])))
        }
        async let competitors = Self.part {
            DFSParser.competitors(try await call(
                "dataforseo_labs/google/competitors_domain/live",
                with(["target": domain, "limit": 11, "exclude_top_domains": true])), target: domain)
        }
        return SiteReport(
            domain: domain, countryCode: country.code, fetchedAt: Date(),
            overview: await overview, backlinks: await backlinks,
            keywords: await keywords, competitors: await competitors)
    }

    func keywordReport(keyword: String, country: Country) async -> KeywordReport {
        let g = Self.geo(country)
        func with(_ extra: JSON) -> JSON { g.merging(extra) { _, new in new } }

        async let overview = Self.part {
            DFSParser.keywordOverview(try await call(
                "dataforseo_labs/google/keyword_overview/live", with(["keywords": [keyword]])),
                keyword: keyword)
        }
        async let matching = Self.part {
            DFSParser.matching(try await call(
                "dataforseo_labs/google/keyword_suggestions/live",
                with(["keyword": keyword, "limit": 50, "order_by": ["keyword_info.search_volume,desc"]])),
                seed: keyword)
        }
        async let related = Self.part {
            DFSParser.related(try await call(
                "dataforseo_labs/google/related_keywords/live",
                with(["keyword": keyword, "depth": 2, "limit": 50,
                      "order_by": ["keyword_data.keyword_info.search_volume,desc"]])),
                seed: keyword)
        }
        async let serp = Self.part {
            DFSParser.serp(try await call(
                "serp/google/organic/live/regular", with(["keyword": keyword, "depth": 10])))
        }
        return KeywordReport(
            keyword: keyword, countryCode: country.code, fetchedAt: Date(),
            overview: await overview, matching: await matching,
            related: await related, serp: await serp)
    }
}
