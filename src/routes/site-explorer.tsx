import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { AlertCircle, ExternalLink, Search } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ChartContainer } from "@/components/ui/chart";
import {
  getSiteExplorer,
  LOCATIONS,
  normalizeDomain,
  type Section,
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
      { title: "Site Explorer — SEO data for any domain" },
      {
        name: "description",
        content: "See organic traffic, keywords, backlinks and competitors for any website.",
      },
      { property: "og:title", content: "Site Explorer" },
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

const fmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const fmtFull = new Intl.NumberFormat("en-US");
const fmtMoney = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

function SiteExplorerPage() {
  const { domain, loc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const location = loc ?? LOCATIONS[0].code;
  const [input, setInput] = useState(domain ?? "");
  const fetchSiteExplorer = useServerFn(getSiteExplorer);

  const query = useQuery({
    queryKey: ["site-explorer", domain, location],
    queryFn: () => fetchSiteExplorer({ data: { domain: domain!, location } }),
    enabled: !!domain,
    staleTime: 1000 * 60 * 60, // each lookup costs money — reuse results for an hour
    retry: false,
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const d = normalizeDomain(input);
    if (!d) return;
    setInput(d);
    navigate({ search: { domain: d, loc: location } });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-4">
          <Search className="h-5 w-5 text-primary" />
          <span className="font-semibold">Site Explorer</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter a domain, e.g. example.com"
            className="h-11 flex-1"
            aria-label="Domain"
          />
          <Select
            value={String(location)}
            onValueChange={(v) => navigate({ search: { domain, loc: Number(v) } })}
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

        {!domain && <EmptyState />}
        {domain && query.isLoading && <LoadingState />}
        {domain && query.isError && (
          <ErrorBox message={(query.error as Error).message ?? "Something went wrong."} />
        )}
        {query.data && <Results data={query.data} />}
      </main>
    </div>
  );
}

function EmptyState() {
  return (
    <Card>
      <CardContent className="py-16 text-center">
        <h1 className="text-2xl font-semibold">Analyze any website</h1>
        <p className="mt-2 text-muted-foreground">
          Enter a domain to see its organic traffic, ranking keywords, backlink profile and top
          competitors.
        </p>
      </CardContent>
    </Card>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
      <Skeleton className="h-96" />
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <span>{message}</span>
    </div>
  );
}

function SectionBody<T>({
  section,
  children,
}: {
  section: Section<T>;
  children: (data: T) => ReactNode;
}) {
  return section.ok ? <>{children(section.data)}</> : <ErrorBox message={section.error} />;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums" title={hint}>
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function Results({ data }: { data: SiteExplorerResult }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">
        {data.domain}{" "}
        <a
          href={`https://${data.domain}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex align-middle text-muted-foreground hover:text-foreground"
          aria-label={`Open ${data.domain}`}
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </h1>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">Backlink profile</h2>
          <SectionBody section={data.backlinks}>
            {(b) => (
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Domain rank" value={`${b.domainRank}/100`} />
                <Stat
                  label="Backlinks"
                  value={fmt.format(b.backlinks)}
                  hint={fmtFull.format(b.backlinks)}
                />
                <Stat
                  label="Referring domains"
                  value={fmt.format(b.referringDomains)}
                  hint={fmtFull.format(b.referringDomains)}
                />
                <Stat label="Spam score" value={`${b.spamScore}%`} />
              </div>
            )}
          </SectionBody>
        </div>
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">Organic search</h2>
          <SectionBody section={data.overview}>
            {(o) => (
              <div className="grid grid-cols-2 gap-4">
                <Stat
                  label="Organic traffic / mo"
                  value={fmt.format(o.organicTraffic)}
                  hint={fmtFull.format(Math.round(o.organicTraffic))}
                />
                <Stat
                  label="Organic keywords"
                  value={fmt.format(o.organicKeywords)}
                  hint={fmtFull.format(o.organicKeywords)}
                />
                <Stat label="Traffic value / mo" value={fmtMoney.format(o.trafficValue)} />
                <Stat label="Paid keywords" value={fmt.format(o.paidKeywords)} />
              </div>
            )}
          </SectionBody>
        </div>
      </div>

      {data.overview.ok && <PositionsChart positions={data.overview.data.positions} />}

      <Card>
        <CardHeader>
          <CardTitle>Top organic keywords</CardTitle>
          <CardDescription>
            {data.keywords.ok
              ? `Top ${data.keywords.data.items.length} of ${fmtFull.format(data.keywords.data.total)} keywords, by estimated traffic`
              : "Keywords this site ranks for"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SectionBody section={data.keywords}>
            {(k) =>
              k.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No ranking keywords found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Keyword</TableHead>
                        <TableHead className="text-right">Position</TableHead>
                        <TableHead className="text-right">Volume</TableHead>
                        <TableHead className="text-right">KD</TableHead>
                        <TableHead className="text-right">CPC</TableHead>
                        <TableHead className="text-right">Traffic</TableHead>
                        <TableHead>URL</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {k.items.map((row, i) => (
                        <TableRow key={`${row.keyword}-${i}`}>
                          <TableCell className="font-medium">{row.keyword}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.position ?? "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.volume != null ? fmtFull.format(row.volume) : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.difficulty ?? "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.cpc != null ? `$${row.cpc.toFixed(2)}` : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.traffic != null ? fmtFull.format(Math.round(row.traffic)) : "—"}
                          </TableCell>
                          <TableCell className="max-w-[16rem] truncate">
                            {row.url ? (
                              <a
                                href={row.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-muted-foreground hover:text-foreground hover:underline"
                                title={row.url}
                              >
                                {row.url.replace(/^https?:\/\/(www\.)?/, "")}
                              </a>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )
            }
          </SectionBody>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Organic competitors</CardTitle>
          <CardDescription>Sites that rank for the same keywords</CardDescription>
        </CardHeader>
        <CardContent>
          <SectionBody section={data.competitors}>
            {(c) =>
              c.length === 0 ? (
                <p className="text-sm text-muted-foreground">No competitors found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Domain</TableHead>
                        <TableHead className="text-right">Common keywords</TableHead>
                        <TableHead className="text-right">Avg. position</TableHead>
                        <TableHead className="text-right">Organic keywords</TableHead>
                        <TableHead className="text-right">Organic traffic</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {c.map((row) => (
                        <TableRow key={row.domain}>
                          <TableCell className="font-medium">
                            <CompetitorLink domain={row.domain} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtFull.format(row.commonKeywords)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.avgPosition != null ? row.avgPosition.toFixed(1) : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.organicKeywords != null ? fmt.format(row.organicKeywords) : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.organicTraffic != null ? fmt.format(row.organicTraffic) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )
            }
          </SectionBody>
        </CardContent>
      </Card>
    </div>
  );
}

function CompetitorLink({ domain }: { domain: string }) {
  const { loc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <button
      type="button"
      className="hover:underline"
      onClick={() => {
        navigate({ search: { domain, loc } });
        window.scrollTo({ top: 0 });
      }}
    >
      {domain}
    </button>
  );
}

function PositionsChart({ positions }: { positions: { label: string; count: number }[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Keywords by Google position</CardTitle>
        <CardDescription>How many keywords rank in each position range</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={{ count: { label: "Keywords", color: "var(--primary)" } }}
          className="h-56 w-full"
        >
          <BarChart data={positions} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.4} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(v: number) => fmt.format(v)}
            />
            <Tooltip
              cursor={{ fillOpacity: 0.08 }}
              formatter={(v: number) => [fmtFull.format(v), "Keywords"]}
              labelFormatter={(l: string) => `Position ${l}`}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--popover-foreground)",
              }}
            />
            <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={56} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
