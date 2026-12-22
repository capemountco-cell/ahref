import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { dfsPost, LOCATIONS, num, numOrNull, settle, type Geo, type Section } from "./dataforseo";

/* ---------- Normalized shapes returned to the page ---------- */

export type KeywordOverview = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  competition: number | null; // 0–1, Google Ads paid competition
  intent: string | null;
  trend: { month: string; volume: number }[]; // oldest → newest
};

export type KeywordIdea = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

export type SerpResult = {
  position: number;
  title: string;
  url: string;
  domain: string;
};

export type KeywordsExplorerResult = {
  keyword: string;
  overview: Section<KeywordOverview | null>;
  matching: Section<{ total: number; items: KeywordIdea[] }>;
  related: Section<KeywordIdea[]>;
  serp: Section<SerpResult[]>;
};

/* ---------- Raw API shapes (only the fields we read) ---------- */

type KeywordDataRaw = {
  keyword?: string;
  keyword_info?: {
    search_volume?: number;
    cpc?: number;
    competition?: number;
    monthly_searches?: { year?: number; month?: number; search_volume?: number }[];
  };
  keyword_properties?: { keyword_difficulty?: number };
  search_intent_info?: { main_intent?: string };
};
type OverviewRaw = { items?: KeywordDataRaw[] }[];
type SuggestionsRaw = { total_count?: number; items?: KeywordDataRaw[] }[];
type RelatedRaw = { items?: { keyword_data?: KeywordDataRaw }[] }[];
type SerpRaw = {
  items?: { type?: string; rank_group?: number; title?: string; url?: string; domain?: string }[];
}[];

/* ---------- Helpers ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toIdea(k: KeywordDataRaw): KeywordIdea {
  return {
    keyword: k.keyword ?? "",
    volume: numOrNull(k.keyword_info?.search_volume),
    difficulty: numOrNull(k.keyword_properties?.keyword_difficulty),
    cpc: numOrNull(k.keyword_info?.cpc),
    intent: k.search_intent_info?.main_intent ?? null,
  };
}

export function normalizeKeyword(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}

/* ---------- Endpoint wrappers ---------- */

async function fetchOverview(keyword: string, geo: Geo): Promise<KeywordOverview | null> {
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/keyword_overview/live/
  const result = await dfsPost<OverviewRaw>("dataforseo_labs/google/keyword_overview/live", [
    { keywords: [keyword], ...geo },
  ]);
  const k = result?.[0]?.items?.[0];
  if (!k) return null;
  const trend = (k.keyword_info?.monthly_searches ?? [])
    .filter((m) => m.year && m.month)
    .sort((a, b) => a.year! - b.year! || a.month! - b.month!)
    .slice(-12)
    .map((m) => ({
      month: `${MONTHS[m.month! - 1]} ${String(m.year).slice(2)}`,
      volume: num(m.search_volume),
    }));
  return {
    ...toIdea(k),
    keyword: k.keyword ?? keyword,
    competition: numOrNull(k.keyword_info?.competition),
    trend,
  };
}

async function fetchMatching(
  keyword: string,
  geo: Geo,
): Promise<{ total: number; items: KeywordIdea[] }> {
  // Keywords that contain the seed phrase.
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/keyword_suggestions/live/
  const result = await dfsPost<SuggestionsRaw>("dataforseo_labs/google/keyword_suggestions/live", [
    { keyword, ...geo, limit: 50, order_by: ["keyword_info.search_volume,desc"] },
  ]);
  const r = result?.[0] ?? {};
  return {
    total: num(r.total_count),
    items: (r.items ?? []).filter((k) => k.keyword !== keyword).map(toIdea),
  };
}

async function fetchRelated(keyword: string, geo: Geo): Promise<KeywordIdea[]> {
  // Keywords from Google's "searches related to" graph.
  // https://docs.dataforseo.com/v3/dataforseo_labs/google/related_keywords/live/
  const result = await dfsPost<RelatedRaw>("dataforseo_labs/google/related_keywords/live", [
    {
      keyword,
      ...geo,
      depth: 2,
      limit: 50,
      order_by: ["keyword_data.keyword_info.search_volume,desc"],
    },
  ]);
  return (result?.[0]?.items ?? [])
    .map((it) => it.keyword_data)
    .filter((k): k is KeywordDataRaw => !!k?.keyword && k.keyword !== keyword)
    .map(toIdea);
}

async function fetchSerp(keyword: string, geo: Geo): Promise<SerpResult[]> {
  // Live Google top 10.
  // https://docs.dataforseo.com/v3/serp/google/organic/live/regular/
  const result = await dfsPost<SerpRaw>("serp/google/organic/live/regular", [
    { keyword, ...geo, depth: 10 },
  ]);
  return (result?.[0]?.items ?? [])
    .filter((it) => it.type === "organic" && it.url)
    .slice(0, 10)
    .map((it) => ({
      position: num(it.rank_group),
      title: it.title ?? it.url!,
      url: it.url!,
      domain: it.domain ?? new URL(it.url!).hostname,
    }));
}

/* ---------- Server function used by the page ---------- */

const inputSchema = z.object({
  keyword: z
    .string()
    .transform(normalizeKeyword)
    .refine((k) => k.length > 0 && k.length <= 80, "Enter a keyword (up to 80 characters)"),
  location: z.number().refine((c) => LOCATIONS.some((l) => l.code === c), "Unknown location"),
});

export const getKeywordsExplorer = createServerFn({ method: "POST" })
  .validator((input: z.input<typeof inputSchema>) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<KeywordsExplorerResult> => {
    const loc = LOCATIONS.find((l) => l.code === data.location)!;
    const geo: Geo = { location_code: loc.code, language_code: loc.language };
    const keyword = data.keyword;

    const [overview, matching, related, serp] = await Promise.all([
      settle(fetchOverview(keyword, geo)),
      settle(fetchMatching(keyword, geo)),
      settle(fetchRelated(keyword, geo)),
      settle(fetchSerp(keyword, geo)),
    ]);

    return { keyword, overview, matching, related, serp };
  });
