import { afterEach, describe, expect, it, vi } from "vitest";

import { dfsPost } from "./dataforseo";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("dfsPost", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends path and body to the Supabase proxy and returns the task result", async () => {
    const fetchMock = mockFetch(200, {
      status_code: 20000,
      tasks: [{ status_code: 20000, status_message: "Ok.", result: [{ ok: 1 }] }],
    });
    await expect(dfsPost("backlinks/summary/live", [{ target: "a.com" }])).resolves.toEqual([
      { ok: 1 },
    ]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/functions/v1/dataforseo-proxy");
    expect(JSON.parse(init.body as string)).toEqual({
      path: "backlinks/summary/live",
      body: [{ target: "a.com" }],
    });
  });

  it("surfaces the proxy's error message", async () => {
    mockFetch(400, { error: "Endpoint not allowed." });
    await expect(dfsPost("x", [{}])).rejects.toThrow("Endpoint not allowed.");
  });

  it("explains a DataForSEO auth failure", async () => {
    mockFetch(401, { status_code: 40100 });
    await expect(dfsPost("x", [{}])).rejects.toThrow(/Supabase Vault/);
  });

  it("surfaces a failed DataForSEO task", async () => {
    mockFetch(200, {
      status_code: 20000,
      tasks: [{ status_code: 40501, status_message: "Invalid Field", result: null }],
    });
    await expect(dfsPost("x", [{}])).rejects.toThrow("Invalid Field");
  });
});
