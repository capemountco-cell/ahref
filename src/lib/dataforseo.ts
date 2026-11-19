import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/*
 * DataForSEO client. Everything that touches credentials runs only inside server
 * function handlers, so DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD (Lovable Secrets)
 * never reach the browser.
 */

const API_BASE = "https://api.dataforseo.com/v3/";

class DataForSeoError extends Error {}

// Strip whitespace, newlines and wrapping quotes that often sneak in when pasting.
function cleanSecret(value: string | undefined): string {
  return (value ?? "")
    .trim()
    .replace(/^["'`](.*)["'`]$/s, "$1")
    .trim();
}

type Credentials = { login: string; password: string };

function splitPair(value: string): Credentials | null {
  const i = value.indexOf(":");
  if (i <= 0 || i === value.length - 1) return null;
  return { login: value.slice(0, i), password: value.slice(i + 1) };
}

// Reads the secrets and works out the real login and password. Besides the normal
// case it accepts: the Base64 string from DataForSEO's "API password" email, or
// "login:password", pasted into either secret; and the two secrets swapped.
export function resolveCredentials(): Credentials | null {
  const login = cleanSecret(process.env["DATAFORSEO_LOGIN"]);
  const password = cleanSecret(process.env["DATAFORSEO_PASSWORD"]);

  for (const candidate of [password, login]) {
    if (!candidate) continue;
    if (candidate.includes(":")) {
      const pair = splitPair(candidate);
      if (pair) return pair;
    }
    if (/^[A-Za-z0-9+/]{16,}={0,2}$/.test(candidate) && candidate.length % 4 === 0) {
      try {
        const decoded = atob(candidate);
        if (/^[^:\s]+@[^:\s]+:\S+$/.test(decoded)) return splitPair(decoded);
      } catch {
        // not base64 — fall through
      }
    }
  }

  if (!login || !password) return null;
  // API logins are email addresses; if only the password looks like one, they're swapped.
  if (!login.includes("@") && password.includes("@")) {
    return { login: password, password: login };
  }
  return { login, password };
}

export function resolveAuthToken(): string | null {
  const c = resolveCredentials();
  return c ? btoa(`${c.login}:${c.password}`) : null;
}

// "dfs@example.com" -> "d•••@example.com" — enough to spot the wrong login without
// publishing it.
export function maskLogin(login: string): string {
  const at = login.lastIndexOf("@");
  if (at <= 0) return `${login.slice(0, 1)}••• (not an email address)`;
  return `${login.slice(0, 1)}•••${login.slice(at)}`;
}

export async function dfsPost<T>(path: string, body: unknown): Promise<T> {
  const creds = resolveCredentials();
  if (!creds) {
    throw new DataForSeoError(
      "DataForSEO credentials are missing. Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Lovable Secrets.",
    );
  }

  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${creds.login}:${creds.password}`)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    throw new DataForSeoError(
      `DataForSEO rejected the API login or password. The app sent login "${maskLogin(creds.login)}" and a ${creds.password.length}-character password. ` +
        "In Lovable Secrets, DATAFORSEO_LOGIN must be the API login shown on app.dataforseo.com → API Access (not your sign-in email), and DATAFORSEO_PASSWORD your current 16-character API password.",
    );
  }

  const json = (await res.json().catch(() => null)) as {
    status_code?: number;
    status_message?: string;
    tasks?: { status_code: number; status_message: string; result: T | null }[];
  } | null;

  if (!json) throw new DataForSeoError(`DataForSEO returned HTTP ${res.status}.`);
  if (json.status_code !== 20000) {
    throw new DataForSeoError(json.status_message ?? `DataForSEO error ${json.status_code}`);
  }
  const task = json.tasks?.[0];
  if (!task || task.status_code !== 20000) {
    throw new DataForSeoError(task?.status_message ?? "DataForSEO task failed.");
  }
  return task.result as T;
}

/* ---------- Normalized shapes returned to the page ---------- */

export type Overview = {
  organicTraffic: number;
  organicKeywords: number;
  trafficValue: number;
  paidKeywords: number;
  positions: { label: string; count: number }[];
};

export type BacklinkSummary = {
  domainRank: number; // 0–100
  backlinks: number;
  referringDomains: number;
  referringIps: number;
  brokenBacklinks: number;
  spamScore: number;
};

export type RankedKeyword = {
  keyword: string;
  position: number | null;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  traffic: number | null;
  url: string | null;
};

export type Competitor = {
  domain: string;
  commonKeywords: number;
  avgPosition: number | null;
  organicTraffic: number | null;
  organicKeywords: number | null;
};

export type Section<T> = { ok: true; data: T } | { ok: false; error: string };

export type SiteExplorerResult = {
  domain: string;
  overview: Section<Overview>;
  backlinks: Section<BacklinkSummary>;
  keywords: Section<{ total: number; items: RankedKeyword[] }>;
  competitors: Section<Competitor[]>;
};

/* ---------- Helpers ---------- */

// "https://www.Example.com/path?x" -> "example.com"
export function normalizeDomain(input: string): string {
  let d = input.trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, "");
  d = d.split(/[/?#]/)[0] ?? "";
  d = d.replace(/^www\./, "");
  return d;
}

export const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export async function settle<T>(p: Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await p };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Request failed." };
  }
}

/* ---------- Raw API shapes (only the fields we read) ---------- */

type Metrics = Partial<
  Record<
    | "etv"
    | "count"
    | "estimated_paid_traffic_cost"
    | "pos_1"
    | "pos_2_3"
    | "pos_4_10"
    | "pos_11_20"
    | "pos_21_30"
    | "pos_31_40"
    | "pos_41_50"
    | "pos_51_60"
    | "pos_61_70"
    | "pos_71_80"
    | "pos_81_90"
    | "pos_91_100",
    number
  >
>;
type BacklinkMetrics = Partial<
  Record<
    | "rank"
    | "backlinks"
    | "referring_domains"
    | "referring_ips"
    | "broken_backlinks"
    | "backlinks_spam_score",
    number
  >
>;
type OverviewRaw = { items?: { metrics?: { organic?: Metrics; paid?: Metrics } }[] }[];
type BacklinksRaw = BacklinkMetrics[];
type RankedRaw = {
  total_count?: number;
  items?: {
    keyword_data?: {
      keyword?: string;
      keyword_info?: { search_volume?: number; cpc?: number };
      keyword_properties?: { keyword_difficulty?: number };
    };
    ranked_serp_element?: { serp_item?: { rank_group?: number; etv?: number; url?: string } };
  }[];
}[];
type CompetitorsRaw = {
  items?: {
    domain?: string;
    intersections?: number;
    avg_position?: number;
    full_domain_metrics?: { organic?: Metrics };
  }[];
}[];

/* ---------- Endpoint wrappers ---------- */

export type Geo = { location_code: number; language_code: string };

async function fetchOverview(target: string, geo: Geo): Promise<Overview> {
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/domain_rank_overview/live/
  const result = await dfsPost<OverviewRaw>("dataforseo_labs/google/domain_rank_overview/live", [
    { target, ...geo },
  ]);
  const metrics = result?.[0]?.items?.[0]?.metrics ?? {};
  const o: Metrics = metrics.organic ?? {};
  const p: Metrics = metrics.paid ?? {};
  return {
    organicTraffic: num(o.etv),
    organicKeywords: num(o.count),
    trafficValue: num(o.estimated_paid_traffic_cost),
    paidKeywords: num(p.count),
    positions: [
      { label: "1", count: num(o.pos_1) },
      { label: "2–3", count: num(o.pos_2_3) },
      { label: "4–10", count: num(o.pos_4_10) },
      { label: "11–20", count: num(o.pos_11_20) },
      { label: "21–50", count: num(o.pos_21_30) + num(o.pos_31_40) + num(o.pos_41_50) },
      {
        label: "51–100",
        count:
          num(o.pos_51_60) +
          num(o.pos_61_70) +
          num(o.pos_71_80) +
          num(o.pos_81_90) +
          num(o.pos_91_100),
      },
    ],
  };
}

async function fetchBacklinks(target: string): Promise<BacklinkSummary> {
  // https://docs.dataforseo.com/v3/backlinks/summary/live/
  const result = await dfsPost<BacklinksRaw>("backlinks/summary/live", [
    { target, include_subdomains: true },
  ]);
  const r: BacklinkMetrics = result?.[0] ?? {};
  return {
    domainRank: Math.round(num(r.rank) / 10), // API rank is 0–1000
    backlinks: num(r.backlinks),
    referringDomains: num(r.referring_domains),
    referringIps: num(r.referring_ips),
    brokenBacklinks: num(r.broken_backlinks),
    spamScore: num(r.backlinks_spam_score),
  };
}

async function fetchRankedKeywords(
  target: string,
  geo: Geo,
): Promise<{ total: number; items: RankedKeyword[] }> {
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live/
  const result = await dfsPost<RankedRaw>("dataforseo_labs/google/ranked_keywords/live", [
    {
      target,
      ...geo,
      limit: 50,
      order_by: ["ranked_serp_element.serp_item.etv,desc"],
    },
  ]);
  const r = result?.[0] ?? {};
  const items: RankedKeyword[] = (r.items ?? []).map((it) => {
    const kd = it.keyword_data ?? {};
    const serp = it.ranked_serp_element?.serp_item ?? {};
    return {
      keyword: kd.keyword ?? "",
      position: numOrNull(serp.rank_group),
      volume: numOrNull(kd.keyword_info?.search_volume),
      difficulty: numOrNull(kd.keyword_properties?.keyword_difficulty),
      cpc: numOrNull(kd.keyword_info?.cpc),
      traffic: numOrNull(serp.etv),
      url: serp.url ?? null,
    };
  });
  return { total: num(r.total_count), items };
}

async function fetchCompetitors(target: string, geo: Geo): Promise<Competitor[]> {
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/competitors_domain/live/
  const result = await dfsPost<CompetitorsRaw>("dataforseo_labs/google/competitors_domain/live", [
    { target, ...geo, limit: 11, exclude_top_domains: true },
  ]);
  return (result?.[0]?.items ?? [])
    .filter((it) => !!it.domain && normalizeDomain(it.domain) !== target)
    .slice(0, 10)
    .map((it) => {
      const organic = it.full_domain_metrics?.organic ?? {};
      return {
        domain: it.domain!,
        commonKeywords: num(it.intersections),
        avgPosition: numOrNull(it.avg_position),
        organicTraffic: numOrNull(organic.etv),
        organicKeywords: numOrNull(organic.count),
      };
    });
}

/* ---------- Server function used by the page ---------- */

export const LOCATIONS = [
  { code: 2840, language: "en", label: "United States" },
  { code: 2826, language: "en", label: "United Kingdom" },
  { code: 2124, language: "en", label: "Canada" },
  { code: 2036, language: "en", label: "Australia" },
  { code: 2276, language: "de", label: "Germany" },
  { code: 2250, language: "fr", label: "France" },
  { code: 2724, language: "es", label: "Spain" },
  { code: 2356, language: "en", label: "India" },
] as const;

const inputSchema = z.object({
  domain: z
    .string()
    .transform(normalizeDomain)
    .refine((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d), "Enter a valid domain, like example.com"),
  location: z.number().refine((c) => LOCATIONS.some((l) => l.code === c), "Unknown location"),
});

export const getSiteExplorer = createServerFn({ method: "POST" })
  .validator((input: z.input<typeof inputSchema>) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<SiteExplorerResult> => {
    const loc = LOCATIONS.find((l) => l.code === data.location)!;
    const geo: Geo = { location_code: loc.code, language_code: loc.language };
    const target = data.domain;

    // Run the four calls in parallel; one failing (e.g. no Backlinks subscription)
    // doesn't break the others.
    const [overview, backlinks, keywords, competitors] = await Promise.all([
      settle(fetchOverview(target, geo)),
      settle(fetchBacklinks(target)),
      settle(fetchRankedKeywords(target, geo)),
      settle(fetchCompetitors(target, geo)),
    ]);

    return { domain: target, overview, backlinks, keywords, competitors };
  });
