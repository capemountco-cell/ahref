import { Link } from "@tanstack/react-router";
import { BarChart3 } from "lucide-react";

const NAV = [
  { to: "/site-explorer", label: "Site Explorer" },
  { to: "/keywords-explorer", label: "Keywords Explorer" },
] as const;

export function AppHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center gap-6 overflow-x-auto px-4 py-3">
        <Link to="/site-explorer" className="flex shrink-0 items-center gap-2 font-semibold">
          <BarChart3 className="h-5 w-5 text-primary" aria-label="SEO Toolkit" />
          <span className="hidden sm:inline">SEO Toolkit</span>
        </Link>
        <nav className="flex gap-1 text-sm">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              activeProps={{ className: "bg-accent font-medium text-foreground" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
