// Supabase Edge Function "ahref-dataforseo" (fillsign project, ref qxicmbqqyedtggaowvrr).
//
// The web app's server functions and the iOS app POST { path, body } here. The function
// adds the DataForSEO credentials (Supabase Vault, read through the service-role-only RPC
// public.ahref_get_dataforseo_credentials) and forwards the call. Only the endpoints the
// apps use are allowed, one task per call, limit/depth capped at 100. Successful responses
// are cached for 24h in public.ahref_dfs_cache, so repeat lookups cost nothing.
//
// Not part of the Vite app build. Deploy with the Supabase MCP / CLI:
//   supabase functions deploy ahref-dataforseo --project-ref qxicmbqqyedtggaowvrr

const ALLOWED_PATHS = new Set([
  "dataforseo_labs/google/domain_rank_overview/live",
  "dataforseo_labs/google/ranked_keywords/live",
  "dataforseo_labs/google/competitors_domain/live",
  "dataforseo_labs/google/keyword_overview/live",
  "dataforseo_labs/google/keyword_suggestions/live",
  "dataforseo_labs/google/related_keywords/live",
  "backlinks/summary/live",
  "serp/google/organic/live/regular",
]);
const MAX_LIMIT = 100;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const svcHeaders = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};

let cachedToken: string | null = null;

async function getAuthToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Supabase environment is not configured.");
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ahref_get_dataforseo_credentials`, {
    method: "POST",
    headers: svcHeaders,
    body: "{}",
  });
  if (!res.ok) throw new Error(`Could not read DataForSEO credentials (HTTP ${res.status}).`);
  const rows = (await res.json()) as { login: string | null; password: string | null }[];
  const login = rows[0]?.login?.trim();
  const password = rows[0]?.password?.trim();
  if (!login || !password) throw new Error("DataForSEO credentials are missing from Supabase Vault.");
  cachedToken = btoa(`${login}:${password}`);
  return cachedToken;
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Stable JSON (sorted keys) so equivalent requests share a cache entry.
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

async function readCache(key: string): Promise<unknown | null> {
  try {
    const since = new Date(Date.now() - CACHE_TTL_MS).toISOString();
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/ahref_dfs_cache?cache_key=eq.${key}&created_at=gte.${since}&select=response`,
      { headers: svcHeaders },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { response: unknown }[];
    return rows[0]?.response ?? null;
  } catch {
    return null;
  }
}

async function writeCache(key: string, path: string, response: unknown): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/ahref_dfs_cache?on_conflict=cache_key`, {
      method: "POST",
      headers: { ...svcHeaders, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ cache_key: key, path, response, created_at: new Date().toISOString() }),
    });
  } catch {
    // cache is best-effort
  }
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, data: unknown, extra: Record<string, string> = {}): Response {
  return new Response(typeof data === "string" ? data : JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors, ...extra },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Use POST." });

  let payload: { path?: unknown; body?: unknown };
  try {
    payload = await req.json();
  } catch {
    return json(400, { error: "Body must be JSON." });
  }

  const { path, body } = payload;
  if (typeof path !== "string" || !ALLOWED_PATHS.has(path)) {
    return json(400, { error: "Endpoint not allowed." });
  }
  if (!Array.isArray(body) || body.length !== 1 || typeof body[0] !== "object" || !body[0]) {
    return json(400, { error: "Body must be an array with exactly one task." });
  }
  const task = body[0] as Record<string, unknown>;
  if (typeof task.limit === "number" && task.limit > MAX_LIMIT) task.limit = MAX_LIMIT;
  if (typeof task.depth === "number" && task.depth > MAX_LIMIT) task.depth = MAX_LIMIT;

  const key = await sha256(`${path}|${stable(task)}`);
  const hit = await readCache(key);
  if (hit) return json(200, hit, { "X-Cache": "HIT" });

  let token: string;
  try {
    token = await getAuthToken();
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : "Credential lookup failed." });
  }

  const upstream = await fetch(`https://api.dataforseo.com/v3/${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([task]),
  });
  if (upstream.status === 401) cachedToken = null;
  const text = await upstream.text();

  if (upstream.ok) {
    try {
      const parsed = JSON.parse(text) as { status_code?: number; tasks?: { status_code?: number }[] };
      if (parsed.status_code === 20000 && parsed.tasks?.[0]?.status_code === 20000) {
        await writeCache(key, path, parsed);
      }
    } catch {
      // not JSON — pass through
    }
  }
  return json(upstream.status, text, { "X-Cache": "MISS" });
});
