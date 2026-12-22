// Supabase Edge Function "dataforseo-proxy" (deployed to the kazaa project).
//
// The ahref app's server functions POST { path, body } here. This function adds the
// DataForSEO credentials, which live in Supabase Vault (read through the
// service-role-only RPC public.get_dataforseo_credentials), and forwards the call.
// Only the endpoints the app uses are allowed, so the function can't be used to spend
// the DataForSEO balance on anything else.
//
// Not part of the Vite app build. Deploy with the Supabase MCP / CLI:
//   supabase functions deploy dataforseo-proxy --project-ref owmjaetntlnugtaelvkr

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

let cachedToken: string | null = null;

async function getAuthToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase environment is not configured.");
  const res = await fetch(`${url}/rest/v1/rpc/get_dataforseo_credentials`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`Could not read DataForSEO credentials (HTTP ${res.status}).`);
  const rows = (await res.json()) as { login: string | null; password: string | null }[];
  const login = rows[0]?.login?.trim();
  const password = rows[0]?.password?.trim();
  if (!login || !password)
    throw new Error("DataForSEO credentials are missing from Supabase Vault.");
  cachedToken = btoa(`${login}:${password}`);
  return cachedToken;
}

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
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
  // One task per call, with a capped result size.
  if (!Array.isArray(body) || body.length !== 1 || typeof body[0] !== "object" || !body[0]) {
    return json(400, { error: "Body must be an array with exactly one task." });
  }
  const task = body[0] as Record<string, unknown>;
  if (typeof task.limit === "number" && task.limit > MAX_LIMIT) task.limit = MAX_LIMIT;
  if (typeof task.depth === "number" && task.depth > MAX_LIMIT) task.depth = MAX_LIMIT;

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
  if (upstream.status === 401) cachedToken = null; // re-read Vault next time (e.g. after a reset)

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
});
