import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/*
 * Calls go through the "ahref-dataforseo" Supabase Edge Function (fillsign project).
 * It holds the DataForSEO login/password in Supabase Vault and only forwards the
 * endpoints this app uses; source in infra/supabase/ahref-dataforseo/index.ts.
 * The URL and anon key below are public by design (Supabase's "publishable" key).
 */
const PROXY_URL = "https://qxicmbqqyedtggaowvrr.supabase.co/functions/v1/ahref-dataforseo";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4aWNtYnFxeWVkdGdnYW93dnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxNTM1MDAsImV4cCI6MjEwOTcyOTUwMH0.-Maqm6RtG8nLqHyNa1OPo1kE5yQbgYOwlYatvZsHeV0";

class DataForSeoError extends Error {}

export const NO_BALANCE =
  "Your DataForSEO balance has run out. Add funds at app.dataforseo.com, then try again.";

// 402xx = payment required / insufficient funds.
const isPaymentCode = (code: number | undefined) =>
  typeof code === "number" && code >= 40200 && code < 40300;

export async function dfsPost<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(PROXY_URL, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ path, body }),
    });
  } catch {
    throw new DataForSeoError("Couldn't reach the data service. Please try again.");
  }

  if (res.status === 401) {
    throw new DataForSeoError(
      "DataForSEO rejected the API login or password stored in Supabase Vault (fillsign project).",
    );
  }
  if (res.status === 402) throw new DataForSeoError(NO_BALANCE);
  if (!res.ok && res.headers.get("content-type")?.includes("json")) {
    const err = (await res
      .clone()
      .json()
      .catch(() => null)) as { error?: string } | null;
    if (err?.error) throw new DataForSeoError(err.error);
  }

  const json = (await res.json().catch(() => null)) as {
    status_code?: number;
    status_message?: string;
    tasks?: { status_code: number; status_message: string; result: T | null }[];
  } | null;

  if (!json) throw new DataForSeoError(`DataForSEO returned HTTP ${res.status}.`);
  const task0 = json.tasks?.[0];
  if (isPaymentCode(json.status_code) || isPaymentCode(task0?.status_code)) {
    throw new DataForSeoError(NO_BALANCE);
  }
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
