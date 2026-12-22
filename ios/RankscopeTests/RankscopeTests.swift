import XCTest
@testable import Rankscope

// MARK: - Fixtures (trimmed real DataForSEO responses)

private func envelope(_ result: String, status: Int = 20000, taskStatus: Int = 20000) -> Data {
    """
    {"status_code":\(status),"status_message":"Ok.","tasks":[{"status_code":\(taskStatus),
    "status_message":"\(taskStatus == 20000 ? "Ok." : "Invalid Field: 'target'.")","result":\(result)}]}
    """.data(using: .utf8)!
}

private let overviewJSON = """
[{"items":[{"metrics":{"organic":{"pos_1":120,"pos_2_3":40,"pos_4_10":80,"pos_11_20":60,
"pos_21_30":50,"pos_31_40":40,"pos_41_50":30,"pos_51_60":10,"pos_61_70":10,"pos_71_80":10,
"pos_81_90":10,"pos_91_100":10,"etv":81357.11,"count":692,"estimated_paid_traffic_cost":335912.4},
"paid":{"count":3}}}]}]
"""

private let backlinksJSON = """
[{"rank":524,"backlinks":3200000,"referring_domains":43600,"backlinks_spam_score":7}]
"""

private let rankedJSON = """
[{"total_count":692,"items":[
 {"keyword_data":{"keyword":"ask","keyword_info":{"search_volume":135000,"cpc":3.81},
  "keyword_properties":{"keyword_difficulty":28}},
  "ranked_serp_element":{"serp_item":{"rank_group":1,"etv":67500.2,"url":"https://www.ask.com/"}}},
 {"keyword_data":{"keyword":"ask jeeves","keyword_info":{"search_volume":49500,"cpc":null},
  "keyword_properties":{"keyword_difficulty":null}},
  "ranked_serp_element":{"serp_item":{"rank_group":1,"etv":12200}}}]}]
"""

private let competitorsJSON = """
[{"items":[
 {"domain":"ask.com","intersections":692,"avg_position":28.8},
 {"domain":"apple.com","intersections":316,"avg_position":25.8,
  "full_domain_metrics":{"organic":{"etv":138338401.6,"count":9000000}}},
 {"domain":"va.gov","intersections":237,"avg_position":24.2}]}]
"""

private let keywordOverviewJSON = """
[{"items":[{"keyword":"running shoes","keyword_info":{"search_volume":246000,"cpc":1.17,
"competition":0.99,"monthly_searches":[
 {"year":2026,"month":2,"search_volume":201000},{"year":2025,"month":12,"search_volume":301000},
 {"year":2026,"month":1,"search_volume":246000}]},
"keyword_properties":{"keyword_difficulty":43},"search_intent_info":{"main_intent":"transactional"}}]}]
"""

private let suggestionsJSON = """
[{"total_count":91300,"items":[
 {"keyword":"running shoes","keyword_info":{"search_volume":246000}},
 {"keyword":"nike running shoes","keyword_info":{"search_volume":165000,"cpc":0.93},
  "keyword_properties":{"keyword_difficulty":34},"search_intent_info":{"main_intent":"transactional"}}]}]
"""

private let relatedJSON = """
[{"items":[
 {"keyword_data":{"keyword":"running shoes","keyword_info":{"search_volume":246000}}},
 {"keyword_data":{"keyword":"shoes running","keyword_info":{"search_volume":301000}}}]}]
"""

private let serpJSON = """
[{"items":[
 {"type":"paid","rank_group":1,"url":"https://ads.example.com"},
 {"type":"organic","rank_group":1,"title":"Running Shoes. Nike.com","domain":"google.com",
  "url":"https://google.com/goto?url=abc","breadcrumb":"https://www.nike.com › running-shoes"},
 {"type":"organic","rank_group":2,"title":"Women's Running Shoes","domain":"www.adidas.com",
  "url":"https://www.adidas.com/us/women-running-shoes"}]}]
"""

private func result(_ json: String) throws -> [Any] {
    try DFSParser.taskResult(from: envelope(json))
}

// MARK: - Formatting & input

final class FmtTests: XCTestCase {
    func testNormalizeDomain() {
        XCTAssertEqual(Fmt.normalizeDomain("  https://www.Example.com/path?x=1 "), "example.com")
        XCTAssertEqual(Fmt.normalizeDomain("blog.site.co.uk#top"), "blog.site.co.uk")
        XCTAssertTrue(Fmt.isValidDomain("example.com"))
        XCTAssertFalse(Fmt.isValidDomain("not a domain"))
        XCTAssertFalse(Fmt.isValidDomain("localhost"))
    }

    func testNormalizeKeyword() {
        XCTAssertEqual(Fmt.normalizeKeyword("  Running   SHOES \n"), "running shoes")
    }

    func testSerpDomainPrefersBreadcrumbOverGoogle() {
        XCTAssertEqual(
            Fmt.serpDomain(domain: "google.com", breadcrumb: "https://www.nike.com › x", url: "https://google.com/goto"),
            "nike.com")
        XCTAssertEqual(Fmt.serpDomain(domain: "www.hoka.com", breadcrumb: nil, url: "https://www.hoka.com/x"), "hoka.com")
        XCTAssertEqual(Fmt.serpDomain(domain: nil, breadcrumb: nil, url: "https://example.org/a"), "example.org")
    }

    func testCompactNumbers() {
        XCTAssertEqual(Fmt.compact(0), "0")
        XCTAssertEqual(Fmt.compact(341.8), "342")
        XCTAssertEqual(Fmt.compact(1000), "1K")
        XCTAssertEqual(Fmt.compact(81357.11), "81.4K")
        XCTAssertEqual(Fmt.compact(999_960), "1M")
        XCTAssertEqual(Fmt.compact(4_100_000), "4.1M")
        XCTAssertEqual(Fmt.compact(138_338_401), "138.3M")
        XCTAssertEqual(Fmt.money(335_912.4), "$335.9K")
        XCTAssertEqual(Fmt.cpc(1.172), "$1.17")
        XCTAssertEqual(Fmt.full(43600), "43,600")
    }

    func testDifficultyAndIntentLabels() {
        XCTAssertEqual(Fmt.difficultyLabel(5), "Very easy")
        XCTAssertEqual(Fmt.difficultyLabel(28), "Easy")
        XCTAssertEqual(Fmt.difficultyLabel(43), "Medium")
        XCTAssertEqual(Fmt.difficultyLabel(67), "Hard")
        XCTAssertEqual(Fmt.difficultyLabel(80), "Very hard")
        XCTAssertEqual(Fmt.difficultyLabel(99), "Super hard")
        XCTAssertEqual(Fmt.intentLabel("transactional"), "Transactional")
        XCTAssertNil(Fmt.intentLabel(nil))
    }

    func testAgo() {
        let now = Date()
        XCTAssertEqual(Fmt.ago(now.addingTimeInterval(-30), now: now), "just now")
        XCTAssertEqual(Fmt.ago(now.addingTimeInterval(-7200), now: now), "2 h ago")
    }
}

// MARK: - Parsing

final class ParserTests: XCTestCase {
    func testEnvelopeErrors() {
        XCTAssertThrowsError(try DFSParser.taskResult(from: envelope("[]", taskStatus: 40501))) { e in
            XCTAssertEqual((e as? APIError)?.errorDescription, "DataForSEO: Invalid Field: 'target'.")
        }
        XCTAssertThrowsError(try DFSParser.taskResult(from: Data("{\"error\":\"Endpoint not allowed.\"}".utf8))) { e in
            XCTAssertEqual(e as? APIError, .server("Endpoint not allowed."))
        }
        XCTAssertThrowsError(try DFSParser.taskResult(from: Data("not json".utf8)))
        XCTAssertEqual(try DFSParser.taskResult(from: envelope("null")).count, 0)
    }

    func testOutOfBalanceIsReportedPlainly() {
        // Shape DataForSEO returns when the balance is used up: top level "Ok.", task 40200.
        XCTAssertThrowsError(try DFSParser.taskResult(from: envelope("null", taskStatus: 40200))) { e in
            XCTAssertEqual(e as? APIError, .noBalance)
        }
        let root402 = Data(#"{"status_code":40200,"status_message":"Payment Required.","tasks":null}"#.utf8)
        XCTAssertThrowsError(try DFSParser.taskResult(from: root402)) { e in
            XCTAssertEqual(e as? APIError, .noBalance)
        }
        XCTAssertTrue(APIError.noBalance.errorDescription!.contains("balance"))
    }

    func testFriendlyMessagesForSystemErrors() {
        XCTAssertTrue(SEOService.isTransient(URLError(.cancelled)))
        XCTAssertTrue(SEOService.isTransient(APIError.http(503)))
        XCTAssertFalse(SEOService.isTransient(APIError.noBalance))
        XCTAssertFalse(SEOService.message(for: URLError(.cancelled)).contains("cancelled"))
    }

    func testSiteOverview() throws {
        let o = DFSParser.siteOverview(try result(overviewJSON))
        XCTAssertEqual(o.organicKeywords, 692)
        XCTAssertEqual(o.organicTraffic, 81357.11, accuracy: 0.01)
        XCTAssertEqual(o.paidKeywords, 3)
        XCTAssertEqual(o.positions.map(\.count), [120, 40, 80, 60, 120, 50])
        XCTAssertEqual(o.positions.map(\.label), ["1", "2–3", "4–10", "11–20", "21–50", "51–100"])
    }

    func testBacklinksRankScaledTo100() throws {
        let b = DFSParser.backlinks(try result(backlinksJSON))
        XCTAssertEqual(b.domainRank, 52)
        XCTAssertEqual(b.referringDomains, 43600)
    }

    func testRankedKeywordsHandleNulls() throws {
        let k = DFSParser.rankedKeywords(try result(rankedJSON))
        XCTAssertEqual(k.total, 692)
        XCTAssertEqual(k.items.count, 2)
        XCTAssertEqual(k.items[0].keyword, "ask")
        XCTAssertEqual(k.items[0].position, 1)
        XCTAssertEqual(k.items[0].difficulty, 28)
        XCTAssertNil(k.items[1].cpc)
        XCTAssertNil(k.items[1].difficulty)
        XCTAssertNil(k.items[1].url)
    }

    func testCompetitorsSkipTheSiteItself() throws {
        let c = DFSParser.competitors(try result(competitorsJSON), target: "ask.com")
        XCTAssertEqual(c.map(\.domain), ["apple.com", "va.gov"])
        XCTAssertEqual(c[0].commonKeywords, 316)
        XCTAssertNil(c[1].organicTraffic)
    }

    func testKeywordOverviewTrendIsSortedOldestFirst() throws {
        let o = try XCTUnwrap(DFSParser.keywordOverview(try result(keywordOverviewJSON), keyword: "running shoes"))
        XCTAssertEqual(o.volume, 246000)
        XCTAssertEqual(o.difficulty, 43)
        XCTAssertEqual(o.intent, "transactional")
        XCTAssertEqual(o.trend.map(\.month), ["Dec 25", "Jan 26", "Feb 26"])
        XCTAssertNil(DFSParser.keywordOverview(try result("[{\"items\":[]}]"), keyword: "x"))
    }

    func testIdeasDropTheSeedKeyword() throws {
        let m = DFSParser.matching(try result(suggestionsJSON), seed: "running shoes")
        XCTAssertEqual(m.total, 91300)
        XCTAssertEqual(m.items.map(\.keyword), ["nike running shoes"])
        let r = DFSParser.related(try result(relatedJSON), seed: "running shoes")
        XCTAssertEqual(r.map(\.keyword), ["shoes running"])
    }

    func testSerpKeepsOrganicAndFixesGoogleRedirects() throws {
        let s = DFSParser.serp(try result(serpJSON))
        XCTAssertEqual(s.count, 2)
        XCTAssertEqual(s[0].domain, "nike.com")
        XCTAssertEqual(s[0].url, "https://nike.com")
        XCTAssertEqual(s[1].domain, "adidas.com")
        XCTAssertEqual(s[1].url, "https://www.adidas.com/us/women-running-shoes")
    }
}

// MARK: - Service (with a fake transport)

private struct FakeTransport: DFSTransport {
    var responses: [String: Data]
    var fail: Set<String> = []
    func send(path: String, task: JSON) async throws -> Data {
        if fail.contains(path) { throw APIError.server("Boom on \(path)") }
        guard let d = responses[path] else { throw APIError.http(404) }
        return d
    }
}

final class ServiceTests: XCTestCase {
    func testSiteReportKeepsWorkingSectionsWhenOneFails() async {
        let t = FakeTransport(
            responses: [
                "dataforseo_labs/google/domain_rank_overview/live": envelope(overviewJSON),
                "backlinks/summary/live": envelope(backlinksJSON),
                "dataforseo_labs/google/ranked_keywords/live": envelope(rankedJSON),
            ],
            fail: ["dataforseo_labs/google/competitors_domain/live"])
        let r = await SEOService(transport: t).siteReport(domain: "ask.com", country: Countries.default)
        XCTAssertEqual(r.overview.value?.organicKeywords, 692)
        XCTAssertEqual(r.backlinks.value?.domainRank, 52)
        XCTAssertEqual(r.keywords.value?.items.count, 2)
        XCTAssertEqual(r.competitors.error, "Boom on dataforseo_labs/google/competitors_domain/live")
        XCTAssertTrue(r.hasData)
        XCTAssertEqual(r.errors.count, 1)
    }

    func testKeywordReportAllFailedHasNoData() async {
        let r = await SEOService(transport: FakeTransport(responses: [:]))
            .keywordReport(keyword: "x", country: Countries.byCode(2826))
        XCTAssertFalse(r.hasData)
        XCTAssertEqual(r.countryCode, 2826)
        XCTAssertEqual(r.errors.first, "The server returned an error (HTTP 404).")
    }
}

// MARK: - Persistence

final class FlakyTransport: DFSTransport {
    private let lock = NSLock()
    private var count = 0
    var calls: Int { lock.lock(); defer { lock.unlock() }; return count }
    func send(path: String, task: JSON) async throws -> Data {
        lock.lock(); count += 1; let n = count; lock.unlock()
        if n == 1 { throw URLError(.cancelled) }
        return envelope(serpJSON)
    }
}

final class RetryTests: XCTestCase {
    func testInterruptedRequestIsRetriedOnce() async {
        let t = FlakyTransport()
        let r = await SEOService(transport: t).keywordReport(keyword: "running shoes", country: Countries.default)
        // The first call (whichever section got it) was dropped and retried, so no section shows "cancelled".
        XCTAssertFalse(r.errors.contains { $0.lowercased().contains("cancel") })
        XCTAssertEqual(t.calls, 5)
    }
}

final class StorageTests: XCTestCase {
    func testRecentsNewestFirstDedupedAndCapped() {
        var list: [RecentSearch] = []
        for i in 0..<20 {
            list = Recents.adding(.init(kind: .site, query: "s\(i).com", countryCode: 2840, at: Date()), to: list)
        }
        XCTAssertEqual(list.count, Recents.max)
        XCTAssertEqual(list.first?.query, "s19.com")
        list = Recents.adding(.init(kind: .site, query: "s15.com", countryCode: 2840, at: Date()), to: list)
        XCTAssertEqual(list.first?.query, "s15.com")
        XCTAssertEqual(list.filter { $0.query == "s15.com" }.count, 1)
        list = Recents.adding(.init(kind: .keyword, query: "s15.com", countryCode: 2840, at: Date()), to: list)
        XCTAssertEqual(list.filter { $0.query == "s15.com" }.count, 2)
    }

    func testRecentsStoreRoundTrip() throws {
        let suite = "rankscope.tests.\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = RecentsStore(defaults: defaults)
        XCTAssertEqual(store.load(), [])
        let item = RecentSearch(kind: .keyword, query: "seo tools", countryCode: 2826, at: Date(timeIntervalSince1970: 1000))
        store.save([item])
        XCTAssertEqual(RecentsStore(defaults: defaults).load(), [item])
    }

    func testReportCacheRoundTripAndExpiry() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let cache = ReportCache(directory: dir)
        let fetched = Date()
        let report = SiteReport(
            domain: "ask.com", countryCode: 2840, fetchedAt: fetched,
            overview: .failed("x"),
            backlinks: .ok(BacklinkSummary(domainRank: 52, backlinks: 1, referringDomains: 2, spamScore: 0)),
            keywords: .ok(RankedKeywords(total: 0, items: [])),
            competitors: .ok([]))
        let key = ReportCache.key(.site, "ask.com", 2840)
        cache.write(report, key: key)

        let back = try XCTUnwrap(cache.read(SiteReport.self, key: key, now: fetched))
        XCTAssertEqual(back.backlinks.value?.domainRank, 52)
        XCTAssertEqual(back.overview.error, "x")
        XCTAssertNil(cache.read(SiteReport.self, key: key, now: fetched.addingTimeInterval(ReportCache.ttl + 1)))
        XCTAssertNil(cache.read(KeywordReport.self, key: ReportCache.key(.keyword, "ask.com", 2840)))

        cache.clear()
        XCTAssertNil(cache.read(SiteReport.self, key: key, now: fetched))
    }

    func testCacheKeysAreFileSafe() {
        XCTAssertEqual(ReportCache.key(.keyword, "running shoes/2", 2840), "keyword-2840-running%20shoes%2F2")
    }
}
