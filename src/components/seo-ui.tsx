import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import type { Section } from "@/lib/dataforseo";

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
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

export function Stat({
  label,
  value,
  hint,
  sub,
}: {
  label: string;
  value: string;
  hint?: string | undefined;
  sub?: string | undefined;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums" title={hint}>
          {value}
        </div>
        {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}
