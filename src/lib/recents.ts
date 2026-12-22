// Recent searches, kept in this browser only (localStorage). Storage may be unavailable
// (private mode, blocked site data), so every access is guarded and the app works without it.
import { useCallback, useEffect, useState } from "react";

export type RecentKind = "site" | "keyword";
export type Recent = { kind: RecentKind; query: string; loc: number; at: number };

const KEY = "rankscope.recents.v1";
const MAX = 8;

export function addRecent(list: Recent[], item: Omit<Recent, "at">, now = Date.now()): Recent[] {
  const rest = list.filter(
    (r) => !(r.kind === item.kind && r.query === item.query && r.loc === item.loc),
  );
  return [{ ...item, at: now }, ...rest].slice(0, MAX);
}

function read(): Recent[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is Recent =>
        !!r &&
        (r.kind === "site" || r.kind === "keyword") &&
        typeof r.query === "string" &&
        typeof r.loc === "number",
    );
  } catch {
    return [];
  }
}

function write(list: Recent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // ignore — recents are a convenience
  }
}

export function useRecents() {
  const [recents, setRecents] = useState<Recent[]>([]);
  useEffect(() => setRecents(read()), []);
  const remember = useCallback((item: Omit<Recent, "at">) => {
    setRecents((prev) => {
      const next = addRecent(prev.length ? prev : read(), item);
      write(next);
      return next;
    });
  }, []);
  const clear = useCallback(() => {
    write([]);
    setRecents([]);
  }, []);
  return { recents, remember, clear };
}
