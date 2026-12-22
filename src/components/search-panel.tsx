import type { FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Globe, ListFilter, Search } from "lucide-react";

import { Chips, Eyebrow, Glass, PrimaryButton, Row, SectionTitle } from "@/components/rk-ui";
import { LOCATIONS } from "@/lib/dataforseo";
import type { Recent, RecentKind } from "@/lib/recents";

const COPY: Record<
  RecentKind,
  { eyebrow: string; title: string; dim: string; body: string; placeholder: string; label: string }
> = {
  site: {
    eyebrow: "Site Explorer",
    title: "See how any site ranks",
    dim: "on Google.",
    body: "Traffic, keywords, backlinks and competitors for any domain.",
    placeholder: "example.com",
    label: "Website domain",
  },
  keyword: {
    eyebrow: "Keywords Explorer",
    title: "Find keywords worth",
    dim: "ranking for.",
    body: "Search volume, difficulty, ideas and today's Google top 10.",
    placeholder: "running shoes",
    label: "Keyword",
  },
};

const COUNTRIES = LOCATIONS.map((l) => ({ value: l.code as number, label: l.label }));
export const countryShort = (code: number) =>
  ({
    2840: "US",
    2826: "UK",
    2124: "CA",
    2036: "AU",
    2276: "DE",
    2250: "FR",
    2724: "ES",
    2356: "IN",
  })[code] ?? "";
export const countryName = (code: number) => LOCATIONS.find((l) => l.code === code)?.label ?? "";

export function SearchPanel({
  kind,
  value,
  onValue,
  onSubmit,
  country,
  onCountry,
  busy,
  hero,
  recents,
  onClearRecents,
}: {
  kind: RecentKind;
  value: string;
  onValue: (v: string) => void;
  onSubmit: () => void;
  country: number;
  onCountry: (code: number) => void;
  busy: boolean;
  hero: boolean;
  recents: Recent[];
  onClearRecents: () => void;
}) {
  const c = COPY[kind];
  const navigate = useNavigate();

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  function openRecent(r: Recent) {
    if (r.kind === "site")
      navigate({ to: "/site-explorer", search: { domain: r.query, loc: r.loc } });
    else navigate({ to: "/keywords-explorer", search: { keyword: r.query, loc: r.loc } });
  }

  return (
    <div className="space-y-6">
      {hero && (
        <div className="space-y-3 pt-4">
          <Eyebrow>{c.eyebrow} · Free</Eyebrow>
          <h1 className="text-[38px] font-bold leading-[1.06] tracking-[-0.025em] sm:text-5xl">
            {c.title} <span className="text-white/55">{c.dim}</span>
          </h1>
          <p className="text-base leading-relaxed text-white/70">{c.body}</p>
        </div>
      )}

      <form onSubmit={submit} className="space-y-3.5" role="search">
        <label className="flex h-14 items-center gap-3 rounded-[18px] border border-white/12 bg-white/[0.06] px-[18px] focus-within:border-white/35">
          <Search aria-hidden className="h-5 w-5 shrink-0 text-white/60" />
          <span className="sr-only">{c.label}</span>
          <input
            value={value}
            onChange={(e) => onValue(e.target.value)}
            placeholder={c.placeholder}
            maxLength={kind === "keyword" ? 80 : 253}
            inputMode={kind === "site" ? "url" : "search"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-white outline-none placeholder:text-white/45"
          />
        </label>
        <Chips label="Country" options={COUNTRIES} value={country} onChange={onCountry} />
        <PrimaryButton type="submit" disabled={busy || !value.trim()}>
          {busy ? "Loading…" : "Explore"}
        </PrimaryButton>
      </form>

      {hero && recents.length > 0 && (
        <section className="space-y-2.5">
          <SectionTitle
            title="Recent"
            aside={
              <button
                type="button"
                onClick={onClearRecents}
                className="-my-3 h-11 px-2 text-[15px] font-medium text-white/60 hover:text-white"
              >
                Clear
              </button>
            }
          />
          <Glass className="divide-y divide-white/[0.07] overflow-hidden">
            {recents.map((r) => (
              <Row
                key={`${r.kind}-${r.query}-${r.loc}`}
                onClick={() => openRecent(r)}
                lead={
                  r.kind === "site" ? (
                    <Globe aria-label="Website" className="h-4 w-4 text-[#A9BAFF]" />
                  ) : (
                    <ListFilter aria-label="Keyword" className="h-4 w-4 text-[#E8B6F2]" />
                  )
                }
                title={r.query}
                trail={
                  <span className="text-sm font-normal text-white/50">{countryShort(r.loc)}</span>
                }
              />
            ))}
          </Glass>
        </section>
      )}
    </div>
  );
}
