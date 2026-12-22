import Foundation

/// Input clean-up and display formatting. Mirrors the web app (src/lib) so both show the same.
enum Fmt {
    /// "https://www.Example.com/path?x" -> "example.com"
    static func normalizeDomain(_ input: String) -> String {
        var d = input.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let r = d.range(of: "^[a-z]+://", options: .regularExpression) { d.removeSubrange(r) }
        if let cut = d.firstIndex(where: { $0 == "/" || $0 == "?" || $0 == "#" }) {
            d = String(d[..<cut])
        }
        if d.hasPrefix("www.") { d.removeFirst(4) }
        return d
    }

    static func isValidDomain(_ d: String) -> Bool {
        d.range(of: "^[a-z0-9-]+(\\.[a-z0-9-]+)+$", options: .regularExpression) != nil
    }

    static func normalizeKeyword(_ input: String) -> String {
        input.trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .split(whereSeparator: { $0.isWhitespace })
            .joined(separator: " ")
    }

    /// The real site of a SERP result. DataForSEO sometimes reports `google.com` (a Google
    /// redirect link) as the domain; the breadcrumb ("https://www.nike.com › ...") still names it.
    static func serpDomain(domain: String?, breadcrumb: String?, url: String) -> String {
        var host = domain ?? ""
        if host.isEmpty || host == "google.com" || host == "www.google.com" {
            if let crumb = breadcrumb,
               let r = crumb.range(of: "^https?://[^\\s/›]+", options: .regularExpression) {
                host = String(crumb[r]).replacingOccurrences(
                    of: "^https?://", with: "", options: .regularExpression)
            }
        }
        if host.isEmpty { host = URL(string: url)?.host ?? url }
        host = host.lowercased()
        if host.hasPrefix("www.") { host.removeFirst(4) }
        return host
    }

    static func difficultyLabel(_ kd: Int) -> String {
        switch kd {
        case ..<15: return "Very easy"
        case ..<30: return "Easy"
        case ..<50: return "Medium"
        case ..<70: return "Hard"
        case ..<85: return "Very hard"
        default: return "Super hard"
        }
    }

    static func intentLabel(_ intent: String?) -> String? {
        guard let intent, !intent.isEmpty else { return nil }
        return intent.prefix(1).uppercased() + intent.dropFirst()
    }

    /// 1234 -> "1.2K", 81357 -> "81.4K", 4100000 -> "4.1M", 341.8 -> "342"
    static func compact(_ value: Double) -> String {
        let tiers: [(Double, String)] = [(1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")]
        let sign = value < 0 ? "-" : ""
        let a = abs(value)
        for (i, (size, suffix)) in tiers.enumerated() where a >= size * 0.99995 {
            var r = (a / size * 10).rounded() / 10
            var s = suffix
            if r >= 1000, i > 0 {  // 999.96K -> 1M
                r = (a / tiers[i - 1].0 * 10).rounded() / 10
                s = tiers[i - 1].1
            }
            return sign + oneDecimal(r) + s
        }
        return sign + String(Int(a.rounded()))
    }

    static func full(_ value: Double) -> String {
        grouping.string(from: NSNumber(value: value.rounded())) ?? String(Int(value))
    }

    static func money(_ value: Double) -> String { "$" + compact(value) }

    static func cpc(_ value: Double) -> String { String(format: "$%.2f", value) }

    private static func oneDecimal(_ r: Double) -> String {
        r.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(r)) : String(format: "%.1f", r)
    }

    private static let grouping: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "en_US")
        f.maximumFractionDigits = 0
        return f
    }()

    static func ago(_ date: Date, now: Date = Date()) -> String {
        let s = Int(now.timeIntervalSince(date))
        if s < 60 { return "just now" }
        if s < 3600 { return "\(s / 60) min ago" }
        if s < 86400 { return "\(s / 3600) h ago" }
        return "\(s / 86400) d ago"
    }
}
