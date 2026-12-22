import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { z } from "zod";

import { AppHeader } from "@/components/app-header";
import { ErrorBox, SectionBody, Stat } from "@/components/seo-ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer } from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LOCATIONS, normalizeDomain, type Section } from "@/lib/dataforseo";
import { fmt, fmtFull, tooltipStyle } from "@/lib/format";
import {
  getKeywordsExplorer,
  normalizeKeyword,
  type KeywordIdea,
  type KeywordOverview,
  type KeywordsExplorerResult,
  type SerpResult,
} from "@/lib/keywords-explorer";

const searchSchema = z.object({
  keyword: z.string().optional(),
  loc: z.number().optional(),
});

export const Route = createFileRoute("/keywords-explorer")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Keywords Explorer — search volume, difficulty and ideas" },
      {
        name: "description",
        content:
          "Find search volume, keyword difficulty, CPC, trends, keyword ideas and the current Google top 10 for any keyword.",
      },
      { property: "og:title", content: "Keywords Explorer" },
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

  // Keep the box in sync when the keyword changes via a link (e.g. clicking an idea).
  useEffect(() => setInput(keyword ?? ""), [keyword]);

  const query = useQuery({
    queryKey: ["keywords-explorer", keyword, location],
    queryFn: () => fetchKeywordsExplorer({ data: { keyword: keyword!, location } }),
    enabled: !!keyword,
    staleTime: 1000 * 60 * 60, // each lookup costs money — reuse results for an hour
    retry: false,
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const k = normalizeKeyword(input);
    if (!k) return;
    navigate({ search: { keyword: k, loc: location } });
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter a keyword, e.g. running shoes"
            className="h-11 flex-1"
            aria-label="Keyword"
            maxLength={80}
          />
          <Select
            value={String(location)}
            onValueChange={(v) => navigate({ search: { keyword, loc: Number(v) } })}
          >
            <SelectTrigger className="h-11 sm:w-48" aria-label="Country">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCATIONS.map((l) => (
                <SelectItem key={l.code} value={String(l.code)}>
                  {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" className="h-11" disabled={query.isFetching}>
            {query.isFetching ? "Loading…" : "Explore"}
          </Button>
        </form>

        {!keyword && <EmptyState />}
        {keyword && query.isLoading && <LoadingState />}
        {keyword && query.isError && (
          <ErrorBox message={(query.error as Error).message ?? "Something went wrong."} />
        )}
        {query.data && <Results data={query.data} location={location} />}
      </main>
    </div>
  );
}

function EmptyState() {
  return (
    <Card>
      <CardContent className="py-16 text-center">
        <h1 className="text-2xl font-semibold">Research any keyword</h1>
        <p className="mt-2 text-muted-foreground">
          Enter a keyword to see its search volume, ranking difficulty, cost per click, 12-month
          trend, hundreds of keyword ideas, and who ranks in Google's top 10 right now.
        </p>
      </CardContent>
    </Card>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
      <Skeleton className="h-96" />
    </div>
  );
}

/* ---------- Difficulty ---------- */

function difficultyLabel(kd: number): string {
  if (kd < 15) return "Very easy";
  if (kd < 30) return "Easy";
  if (kd < 50) return "Medium";
  if (kd < 70) return "Hard";
  if (kd < 85) return "Very hard";
  return "Super hard";
}

const INTENT_LABEL: Record<string, string> = {
  informational: "Informational",
  navigational: "Navigational",
  commercial: "Commercial",
  transactional: "Transactional",
};

/* ---------- Results ---------- */

function Results({ data, location }: { data: KeywordsExplorerResult; location: number }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">“{data.keyword}”</h1>

      <SectionBody section={data.overview}>
        {(o) =>
          o ? (
            <OverviewBlock overview={o} />
          ) : (
            <p className="text-sm text-muted-foreground">
              No search data for this keyword in this country yet.
            </p>
          )
        }
      </SectionBody>

      <Card>
        <CardHeader>
          <CardTitle>Keyword ideas</CardTitle>
          <CardDescription>Click any keyword to explore it</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="matching">
            <TabsList>
              <TabsTrigger value="matching">
                Matching terms
                {data.matching.ok && data.matching.data.total > 0 && (
                  <span className="ml-1.5 text-muted-foreground">
                    {fmt.format(data.matching.data.total)}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="related">Related terms</TabsTrigger>
            </TabsList>
            <TabsContent value="matching" className="mt-4">
              <SectionBody section={data.matching}>
                {(m) => <IdeasTable ideas={m.items} location={location} />}
              </SectionBody>
            </TabsContent>
            <TabsContent value="related" className="mt-4">
              <SectionBody section={data.related}>
                {(r) => <IdeasTable ideas={r} location={location} />}
              </SectionBody>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <SerpCard section={data.serp} location={location} />
    </div>
  );
}

function OverviewBlock({ overview: o }: { overview: KeywordOverview }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Keyword difficulty"
          value={o.difficulty != null ? `${o.difficulty}/100` : "—"}
          sub={o.difficulty != null ? difficultyLabel(o.difficulty) : undefined}
        />
        <Stat
          label="Search volume / mo"
          value={o.volume != null ? fmt.format(o.volume) : "—"}
          hint={o.volume != null ? fmtFull.format(o.volume) : undefined}
        />
        <Stat
          label="Cost per click"
          value={o.cpc != null ? `$${o.cpc.toFixed(2)}` : "—"}
          sub={
            o.competition != null
              ? `Ads competition ${Math.round(o.competition * 100)}%`
              : undefined
          }
        />
        <Stat label="Search intent" value={o.intent ? (INTENT_LABEL[o.intent] ?? o.intent) : "—"} />
      </div>

      {o.trend.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Search volume trend</CardTitle>
            <CardDescription>Monthly Google searches over the last 12 months</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={{ volume: { label: "Searches", color: "var(--primary)" } }}
              className="h-56 w-full"
            >
              <BarChart data={o.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.4} />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={(v: number) => fmt.format(v)}
                />
                <Tooltip
                  cursor={{ fillOpacity: 0.08 }}
                  formatter={(v: number) => [fmtFull.format(v), "Searches"]}
                  contentStyle={tooltipStyle}
                />
                <Bar
                  dataKey="volume"
                  fill="var(--color-volume)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function IdeasTable({ ideas, location }: { ideas: KeywordIdea[]; location: number }) {
  if (ideas.length === 0) {
    return <p className="text-sm text-muted-foreground">No keyword ideas found.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Keyword</TableHead>
            <TableHead className="text-right">Volume</TableHead>
            <TableHead className="text-right">KD</TableHead>
            <TableHead className="text-right">CPC</TableHead>
            <TableHead>Intent</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ideas.map((row, i) => (
            <TableRow key={`${row.keyword}-${i}`}>
              <TableCell className="font-medium">
                <Link
                  to="/keywords-explorer"
                  search={{ keyword: row.keyword, loc: location }}
                  className="hover:underline"
                  onClick={() => window.scrollTo({ top: 0 })}
                >
                  {row.keyword}
                </Link>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {row.volume != null ? fmtFull.format(row.volume) : "—"}
              </TableCell>
              <TableCell className="text-right tabular-nums">{row.difficulty ?? "—"}</TableCell>
              <TableCell className="text-right tabular-nums">
                {row.cpc != null ? `$${row.cpc.toFixed(2)}` : "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {row.intent ? (INTENT_LABEL[row.intent] ?? row.intent) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function SerpCard({ section, location }: { section: Section<SerpResult[]>; location: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>SERP overview</CardTitle>
        <CardDescription>Who ranks in Google's top 10 right now</CardDescription>
      </CardHeader>
      <CardContent>
        <SectionBody section={section}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No organic results found.</p>
            ) : (
              <ol className="divide-y">
                {rows.map((r) => (
                  <li key={`${r.position}-${r.url}`} className="flex gap-4 py-3">
                    <span className="w-6 shrink-0 text-right font-semibold tabular-nums text-muted-foreground">
                      {r.position}
                    </span>
                    <div className="min-w-0 flex-1">
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate font-medium hover:underline"
                        title={r.title}
                      >
                        {r.title}
                      </a>
                      <div className="truncate text-sm text-muted-foreground" title={r.url}>
                        {r.url.replace(/^https?:\/\/(www\.)?/, "")}
                      </div>
                    </div>
                    <Link
                      to="/site-explorer"
                      search={{ domain: normalizeDomain(r.domain), loc: location }}
                      className="shrink-0 self-center text-sm text-primary hover:underline"
                    >
                      Explore site
                    </Link>
                  </li>
                ))}
              </ol>
            )
          }
        </SectionBody>
      </CardContent>
    </Card>
  );
}
