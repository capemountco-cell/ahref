import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, Tooltip, XAxis } from "recharts";
import { z } from "zod";

import {
  AppShell,
  chartTooltipStyle,
  Empty,
  ErrorBox,
  Eyebrow,
  Glass,
  List,
  Row,
  SectionBody,
  SectionTitle,
  Segmented,
  Shimmer,
  Stat,
} from "@/components/rk-ui";
import { countryName, SearchPanel } from "@/components/search-panel";
import { ChartContainer } from "@/components/ui/chart";
import { LOCATIONS, normalizeDomain, type Section } from "@/lib/dataforseo";
import { fmt, fmtFull } from "@/lib/format";
import {
  difficultyLabel,
  getKeywordsExplorer,
  INTENT_LABEL,
  normalizeKeyword,
  type KeywordIdea,
  type KeywordOverview,
  type KeywordsExplorerResult,
  type SerpResult,
} from "@/lib/keywords-explorer";
import { useRecents } from "@/lib/recents";

const searchSchema = z.object({
  keyword: z.string().optional(),
  loc: z.number().optional(),
});

export const Route = createFileRoute("/keywords-explorer")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Keywords Explorer — Rankscope" },
      {
        name: "description",
        content:
          "Find search volume, keyword difficulty, CPC, trends, keyword ideas and the current Google top 10 for any keyword.",
      },
      { property: "og:title", content: "Keywords Explorer — Rankscope" },
      {
        property: "og:description",
        content: "Search volume, difficulty, keyword ideas and the Google top 10 for any keyword.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KeywordsExplorerPage,
});

function KeywordsExplorerPage() {
  const { keyword, loc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const location = loc ?? LOCATIONS[0].code;
  const [input, setInput] = useState(keyword ?? "");
  const fetchKeywordsExplorer = useServerFn(getKeywordsExplorer);
  const { recents, remember, clear } = useRecents();

  // Keep the box in sync when the keyword changes via a link (e.g. tapping an idea).
  useEffect(() => setInput(keyword ?? ""), [keyword]);

  const query = useQuery({
    queryKey: ["keywords-explorer", keyword, location],
    queryFn: () => fetchKeywordsExplorer({ data: { keyword: keyword!, location } }),
    enabled: !!keyword,
    staleTime: 1000 * 60 * 60, // each lookup costs money — reuse results for an hour
    retry: false,
  });

  useEffect(() => {
    if (query.data) remember({ kind: "keyword", query: query.data.keyword, loc: location });
  }, [query.data, location, remember]);

  function onSubmit() {
    const k = normalizeKeyword(input);
    if (!k) return;
    navigate({ search: { keyword: k, loc: location } });
  }

  return (
    <AppShell>
      <div className="space-y-8">
        <SearchPanel
          kind="keyword"
          value={input}
          onValue={setInput}
          onSubmit={onSubmit}
          country={location}
          onCountry={(c) => navigate({ search: { keyword, loc: c } })}
          busy={query.isFetching}
          hero={!keyword}
          recents={recents}
          onClearRecents={clear}
        />

        {keyword && query.isLoading && <LoadingState />}
        {keyword && query.isError && (
          <ErrorBox message={(query.error as Error).message ?? "Something went wrong."} />
        )}
        {query.data && <Results data={query.data} location={location} />}
      </div>
    </AppShell>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading results">
      <Shimmer className="h-12 w-2/3" />
      <Shimmer className="h-[120px]" />
      <div className="grid grid-cols-3 gap-2.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Shimmer key={i} className="h-[84px] rounded-[20px]" />
        ))}
      </div>
      <Shimmer className="h-56" />
      <Shimmer className="h-96" />
    </div>
  );
}

function kdColor(kd: number) {
  if (kd < 30) return "var(--kd-easy)";
  if (kd < 70) return "var(--kd-medium)";
  return "var(--kd-hard)";
}

function Results({ data, location }: { data: KeywordsExplorerResult; location: number }) {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Eyebrow>Keywords Explorer · {countryName(location)}</Eyebrow>
        <h1 className="break-words text-[34px] font-bold leading-tight tracking-[-0.025em]">
          {data.keyword}
        </h1>
      </div>

      <SectionBody section={data.overview}>
        {(o) =>
          o ? (
            <OverviewBlock overview={o} />
          ) : (
            <Empty>No search data for this keyword in this country yet.</Empty>
          )
        }
      </SectionBody>

      <Ideas data={data} location={location} />
      <Serp section={data.serp} location={location} />
    </div>
  );
}

function OverviewBlock({ overview: o }: { overview: KeywordOverview }) {
  const kd = o.difficulty;
  return (
    <div className="space-y-5">
      <Glass className="flex items-center gap-[18px] p-[18px]">
        <div
          className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full"
          style={{
            background:
              kd != null
                ? `conic-gradient(${kdColor(kd)} 0 ${kd}%, rgba(255,255,255,0.1) ${kd}% 100%)`
                : "rgba(255,255,255,0.1)",
          }}
          role="img"
          aria-label={kd != null ? `Keyword difficulty ${kd} out of 100` : "Difficulty unknown"}
        >
          <div className="flex h-[66px] w-[66px] flex-col items-center justify-center rounded-full bg-[oklch(0.18_0.004_286)]">
            <span className="text-2xl font-bold leading-none tabular-nums">{kd ?? "—"}</span>
            <span className="text-[11px] text-white/60">/100</span>
          </div>
        </div>
        <div className="min-w-0 space-y-1">
          <div className="text-[13px] text-white/60">Keyword difficulty</div>
          <div className="text-[22px] font-bold leading-tight">
            {kd != null ? difficultyLabel(kd) : "Unknown"}
          </div>
          {o.competition != null && (
            <div className="text-sm text-white/70">
              Google Ads competition {Math.round(o.competition * 100)}%
            </div>
          )}
        </div>
      </Glass>

      <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-2.5">
        <Stat
          label="Volume"
          value={o.volume != null ? fmt.format(o.volume) : "—"}
          title={o.volume != null ? fmtFull.format(o.volume) : undefined}
        />
        <Stat label="CPC" value={o.cpc != null ? `$${o.cpc.toFixed(2)}` : "—"} />
        <Stat
          label="Intent"
          value={
            <span className="text-base leading-[2]">
              {o.intent ? (INTENT_LABEL[o.intent] ?? o.intent) : "—"}
            </span>
          }
        />
      </div>

      {o.trend.length > 0 && (
        <Glass className="p-[18px]">
          <h2 className="text-lg font-semibold tracking-tight">Search trend</h2>
          <p className="mb-3 mt-1 text-sm text-white/60">Monthly Google searches, last 12 months</p>
          <ChartContainer
            config={{ volume: { label: "Searches", color: "var(--chart-2)" } }}
            className="h-40 w-full"
          >
            <BarChart data={o.trend} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 13 }}
                interval="preserveStartEnd"
              />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.06)" }}
                formatter={(v: number) => [fmtFull.format(v), "Searches"]}
                contentStyle={chartTooltipStyle}
              />
              <Bar
                dataKey="volume"
                fill="var(--color-volume)"
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ChartContainer>
        </Glass>
      )}
    </div>
  );
}

function Ideas({ data, location }: { data: KeywordsExplorerResult; location: number }) {
  const [tab, setTab] = useState<"matching" | "related">("matching");
  const matchingCount =
    data.matching.ok && data.matching.data.total > 0
      ? ` · ${fmt.format(data.matching.data.total)}`
      : "";
  return (
    <section className="space-y-3">
      <SectionTitle title="Keyword ideas" aside="tap to explore" />
      <Segmented
        label="Idea type"
        value={tab}
        onChange={setTab}
        options={[
          { value: "matching", label: `Matching${matchingCount}` },
          { value: "related", label: "Related" },
        ]}
      />
      {tab === "matching" ? (
        <SectionBody section={data.matching}>
          {(m) => <IdeasList ideas={m.items} location={location} />}
        </SectionBody>
      ) : (
        <SectionBody section={data.related}>
          {(r) => <IdeasList ideas={r} location={location} />}
        </SectionBody>
      )}
    </section>
  );
}

function IdeasList({ ideas, location }: { ideas: KeywordIdea[]; location: number }) {
  const navigate = useNavigate({ from: Route.fullPath });
  const [showAll, setShowAll] = useState(false);
  if (ideas.length === 0) return <Empty>No keyword ideas found.</Empty>;
  return (
    <List>
      {(showAll ? ideas : ideas.slice(0, 10)).map((row, i) => (
        <Row
          key={`${row.keyword}-${i}`}
          title={row.keyword}
          meta={[
            row.difficulty != null ? `KD ${row.difficulty}` : "KD —",
            row.cpc != null ? `$${row.cpc.toFixed(2)}` : null,
            row.intent ? (INTENT_LABEL[row.intent] ?? row.intent) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          trail={row.volume != null ? fmt.format(row.volume) : "—"}
          onClick={() => {
            navigate({ search: { keyword: row.keyword, loc: location } });
            window.scrollTo({ top: 0 });
          }}
        />
      ))}
      {ideas.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll((s) => !s)}
          className="h-[52px] w-full text-[15px] font-semibold text-[#A9BAFF] hover:bg-white/[0.04]"
        >
          {showAll ? "Show fewer" : `Show all ${ideas.length}`}
        </button>
      )}
    </List>
  );
}

function Serp({ section, location }: { section: Section<SerpResult[]>; location: number }) {
  const navigate = useNavigate();
  return (
    <section className="space-y-2.5">
      <SectionTitle title="Google top 10" aside="tap a site to explore it" />
      <SectionBody section={section}>
        {(rows) =>
          rows.length === 0 ? (
            <Empty>No organic results found.</Empty>
          ) : (
            <List>
              {rows.map((r) => (
                <Row
                  key={`${r.position}-${r.url}`}
                  lead={r.position}
                  title={r.title}
                  meta={r.domain}
                  onClick={() => {
                    navigate({
                      to: "/site-explorer",
                      search: { domain: normalizeDomain(r.domain), loc: location },
                    });
                    window.scrollTo({ top: 0 });
                  }}
                />
              ))}
            </List>
          )
        }
      </SectionBody>
    </section>
  );
}
