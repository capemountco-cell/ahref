import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, Tooltip, XAxis } from "recharts";
import { ExternalLink } from "lucide-react";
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
  Shimmer,
  Stat,
} from "@/components/rk-ui";
import { countryName, SearchPanel } from "@/components/search-panel";
import { ChartContainer } from "@/components/ui/chart";
import { fmt, fmtFull, fmtMoney } from "@/lib/format";
import { useRecents } from "@/lib/recents";
import {
  getSiteExplorer,
  LOCATIONS,
  normalizeDomain,
  type SiteExplorerResult,
} from "@/lib/dataforseo";

const searchSchema = z.object({
  domain: z.string().optional(),
  loc: z.number().optional(),
});

export const Route = createFileRoute("/site-explorer")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Site Explorer — Rankscope" },
      {
        name: "description",
        content: "See organic traffic, keywords, backlinks and competitors for any website.",
      },
      { property: "og:title", content: "Site Explorer — Rankscope" },
      {
        property: "og:description",
        content: "See organic traffic, keywords, backlinks and competitors for any website.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SiteExplorerPage,
});

function SiteExplorerPage() {
  const { domain, loc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const location = loc ?? LOCATIONS[0].code;
  const [input, setInput] = useState(domain ?? "");
  const fetchSiteExplorer = useServerFn(getSiteExplorer);
  const { recents, remember, clear } = useRecents();

  useEffect(() => setInput(domain ?? ""), [domain]);

  const query = useQuery({
    queryKey: ["site-explorer", domain, location],
    queryFn: () => fetchSiteExplorer({ data: { domain: domain!, location } }),
    enabled: !!domain,
    staleTime: 1000 * 60 * 60, // each lookup costs money — reuse results for an hour
    retry: false,
  });

  useEffect(() => {
    if (query.data) remember({ kind: "site", query: query.data.domain, loc: location });
  }, [query.data, location, remember]);

  function onSubmit() {
    const d = normalizeDomain(input);
    if (!d) return;
    setInput(d);
    navigate({ search: { domain: d, loc: location } });
  }

  return (
    <AppShell>
      <div className="space-y-8">
        <SearchPanel
          kind="site"
          value={input}
          onValue={setInput}
          onSubmit={onSubmit}
          country={location}
          onCountry={(c) => navigate({ search: { domain, loc: c } })}
          busy={query.isFetching}
          hero={!domain}
          recents={recents}
          onClearRecents={clear}
        />

        {domain && query.isLoading && <LoadingState />}
        {domain && query.isError && (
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
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Shimmer key={i} className="h-[92px] rounded-[22px]" />
        ))}
      </div>
      <Shimmer className="h-56" />
      <Shimmer className="h-96" />
    </div>
  );
}

function Results({ data, location }: { data: SiteExplorerResult; location: number }) {
  const navigate = useNavigate({ from: Route.fullPath });
  const [showAll, setShowAll] = useState(false);
  const o = data.overview.ok ? data.overview.data : null;
  const b = data.backlinks.ok ? data.backlinks.data : null;

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <Eyebrow>Site Explorer · {countryName(location)}</Eyebrow>
          <h1 className="break-all text-[34px] font-bold leading-tight tracking-[-0.025em]">
            {data.domain}
          </h1>
        </div>
        <a
          href={`https://${data.domain}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${data.domain}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] hover:bg-white/[0.12]"
        >
          <ExternalLink className="h-[18px] w-[18px]" />
        </a>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Stat
          label="Domain rank"
          value={
            b ? (
              <>
                {b.domainRank}
                <span className="text-base text-white/50">/100</span>
              </>
            ) : (
              "—"
            )
          }
        />
        <Stat
          label="Organic traffic / mo"
          value={o ? fmt.format(o.organicTraffic) : "—"}
          title={o ? fmtFull.format(Math.round(o.organicTraffic)) : undefined}
        />
        <Stat label="Organic keywords" value={o ? fmtFull.format(o.organicKeywords) : "—"} />
        <Stat
          label="Referring domains"
          value={b ? fmt.format(b.referringDomains) : "—"}
          title={b ? fmtFull.format(b.referringDomains) : undefined}
        />
        <Stat
          label="Backlinks"
          value={b ? fmt.format(b.backlinks) : "—"}
          title={b ? fmtFull.format(b.backlinks) : undefined}
        />
        <Stat label="Traffic value / mo" value={o ? fmtMoney.format(o.trafficValue) : "—"} />
      </div>
      {!data.overview.ok && <ErrorBox message={data.overview.error} />}
      {!data.backlinks.ok && <ErrorBox message={data.backlinks.error} />}

      {o && o.organicKeywords > 0 && (
        <Glass className="p-[18px]">
          <h2 className="text-lg font-semibold tracking-tight">Keywords by position</h2>
          <p className="mb-3 mt-1 text-sm text-white/60">
            Where its {fmtFull.format(o.organicKeywords)} keywords rank on Google
          </p>
          <ChartContainer
            config={{ count: { label: "Keywords", color: "var(--chart-1)" } }}
            className="h-44 w-full"
          >
            <BarChart data={o.positions} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 13 }}
                interval={0}
              />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.06)" }}
                formatter={(v: number) => [fmtFull.format(v), "Keywords"]}
                labelFormatter={(l: string) => `Position ${l}`}
                contentStyle={chartTooltipStyle}
              />
              <Bar
                dataKey="count"
                fill="var(--color-count)"
                radius={[6, 6, 0, 0]}
                maxBarSize={56}
              />
            </BarChart>
          </ChartContainer>
        </Glass>
      )}

      <section className="space-y-2.5">
        <SectionTitle title="Top keywords" aside={data.keywords.ok ? "by traffic" : undefined} />
        <SectionBody section={data.keywords}>
          {(k) =>
            k.items.length === 0 ? (
              <Empty>No ranking keywords found for this country.</Empty>
            ) : (
              <List>
                {(showAll ? k.items : k.items.slice(0, 10)).map((row, i) => (
                  <Row
                    key={`${row.keyword}-${i}`}
                    lead={row.position ?? "—"}
                    title={row.keyword}
                    meta={[
                      row.volume != null ? `${fmt.format(row.volume)} searches` : null,
                      row.difficulty != null ? `KD ${row.difficulty}` : null,
                      row.cpc != null ? `$${row.cpc.toFixed(2)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trail={row.traffic != null ? fmt.format(Math.round(row.traffic)) : "—"}
                    onClick={() => {
                      navigate({
                        to: "/keywords-explorer",
                        search: { keyword: row.keyword, loc: location },
                      });
                      window.scrollTo({ top: 0 });
                    }}
                  />
                ))}
                {k.items.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setShowAll((s) => !s)}
                    className="h-[52px] w-full text-[15px] font-semibold text-[#A9BAFF] hover:bg-white/[0.04]"
                  >
                    {showAll ? "Show fewer" : `Show all ${k.items.length}`}
                  </button>
                )}
              </List>
            )
          }
        </SectionBody>
      </section>

      <section className="space-y-2.5">
        <SectionTitle title="Competitors" aside="shared keywords" />
        <SectionBody section={data.competitors}>
          {(c) =>
            c.length === 0 ? (
              <Empty>No competitors found.</Empty>
            ) : (
              <List>
                {c.map((row) => (
                  <Row
                    key={row.domain}
                    title={row.domain}
                    meta={[
                      `${fmtFull.format(row.commonKeywords)} shared keywords`,
                      row.avgPosition != null ? `avg. pos ${row.avgPosition.toFixed(1)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trail={
                      row.organicTraffic != null
                        ? fmt.format(Math.round(row.organicTraffic))
                        : undefined
                    }
                    onClick={() => {
                      navigate({ search: { domain: row.domain, loc: location } });
                      window.scrollTo({ top: 0 });
                    }}
                  />
                ))}
              </List>
            )
          }
        </SectionBody>
      </section>
    </div>
  );
}
