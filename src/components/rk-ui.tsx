// Rankscope UI kit: the dark glass look (from the Omegle reference) sized for touch.
// Every interactive element is at least 44px tall; body text is 15–17px.
import type { ComponentProps, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Section } from "@/lib/dataforseo";

/* ---------- Page shell ---------- */

export function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="animate-aurora absolute -left-32 -top-24 h-[420px] w-[420px] rounded-full opacity-35 blur-[100px]"
        style={{ background: "var(--aurora-1)" }}
      />
      <div
        className="animate-aurora absolute -right-28 top-[38%] h-[380px] w-[380px] rounded-full opacity-25 blur-[110px]"
        style={{ background: "var(--aurora-2)", animationDelay: "-7s" }}
      />
      <div
        className="absolute bottom-[-140px] left-1/4 h-[320px] w-[320px] rounded-full opacity-15 blur-[120px]"
        style={{ background: "var(--aurora-3)" }}
      />
    </div>
  );
}

const NAV = [
  { to: "/site-explorer", label: "Website" },
  { to: "/keywords-explorer", label: "Keyword" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh text-foreground">
      <Aurora />
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-background/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/site-explorer" className="flex h-11 items-center" aria-label="Rankscope home">
            <span className="bg-white px-2 py-1.5 text-[15px] font-black leading-none tracking-tight text-black">
              RANKSCOPE
            </span>
          </Link>
          <nav
            aria-label="Tools"
            className="flex rounded-full border border-white/10 bg-white/[0.06] p-1"
          >
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="flex h-11 min-w-[92px] items-center justify-center rounded-full px-4 text-[15px] font-semibold text-white/70 transition-colors hover:text-white"
                activeProps={{ className: "!bg-white !text-black" }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}

/* ---------- Surfaces & type ---------- */

export function Glass({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-white/10 bg-white/[0.05] shadow-[0_8px_40px_rgba(0,0,0,0.35)] backdrop-blur-xl",
        className,
      )}
      {...props}
    />
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-xs font-semibold uppercase tracking-[0.22em] text-white/55", className)}>
      {children}
    </p>
  );
}

export function SectionTitle({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {aside && <span className="text-sm text-white/55">{aside}</span>}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  title,
}: {
  label: string;
  value: ReactNode;
  sub?: string | undefined;
  title?: string | undefined;
}) {
  return (
    <Glass className="rounded-[22px] p-4">
      <div className="text-[13px] text-white/60">{label}</div>
      <div
        className="mt-1.5 text-[26px] font-bold leading-tight tracking-tight tabular-nums"
        title={title}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[13px] text-white/60">{sub}</div>}
    </Glass>
  );
}

/* ---------- Controls ---------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid gap-1 rounded-full border border-white/10 bg-white/[0.06] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-11 rounded-full px-3 text-[15px] font-semibold transition-colors",
              on ? "bg-white text-black" : "text-white/75 hover:text-white",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-11 shrink-0 rounded-full border px-[18px] text-[15px] font-medium transition-all active:scale-[0.97]",
              on
                ? "border-white bg-white text-black shadow-[0_6px_20px_-8px_rgba(255,255,255,0.5)]"
                : "border-white/12 bg-white/[0.04] text-white/80 hover:border-white/25 hover:bg-white/[0.08]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function PrimaryButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-[17px] font-semibold text-black shadow-[0_10px_40px_-10px_rgba(255,255,255,0.4)] transition-all hover:bg-white/95 active:scale-[0.98] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

/* ---------- Lists ---------- */

export function List({ children }: { children: ReactNode }) {
  return <Glass className="divide-y divide-white/[0.07] overflow-hidden">{children}</Glass>;
}

/** One tappable row: optional leading badge, title + meta, trailing value, chevron. */
export function Row({
  lead,
  title,
  meta,
  trail,
  chevron = true,
  onClick,
  href,
}: {
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trail?: ReactNode;
  chevron?: boolean;
  onClick?: (() => void) | undefined;
  href?: string | undefined;
}) {
  const inner = (
    <>
      {lead != null && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-[15px] font-bold tabular-nums">
          {lead}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className="truncate text-base font-semibold">{title}</span>
        {meta && <span className="truncate text-[13px] text-white/60">{meta}</span>}
      </span>
      {trail != null && (
        <span className="shrink-0 text-[15px] font-semibold tabular-nums">{trail}</span>
      )}
      {chevron && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-white/40" />}
    </>
  );
  const cls =
    "flex min-h-16 w-full items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-white/[0.04] active:bg-white/[0.07]";
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {inner}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

/* ---------- States ---------- */

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-3xl border border-red-400/30 bg-red-500/10 p-4 text-[15px] text-white/90">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
      <span>{message}</span>
    </div>
  );
}

export function SectionBody<T>({
  section,
  children,
}: {
  section: Section<T>;
  children: (data: T) => ReactNode;
}) {
  return section.ok ? <>{children(section.data)}</> : <ErrorBox message={section.error} />;
}

export function Shimmer({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-3xl bg-white/[0.06]", className)} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <Glass className="p-5 text-[15px] text-white/65">{children}</Glass>;
}

/* ---------- Charts ---------- */

export const chartTooltipStyle = {
  background: "oklch(0.2 0.004 286)",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 14,
  color: "#fff",
  fontSize: 14,
};
