import { describe, expect, it, vi } from "vitest";

import { safeNextPath } from "@/lib/auth/redirect";
import { missingProductionVars, PRODUCTION_REQUIRED } from "@/lib/env";
import { isAllowedOrigin } from "@/lib/security/origin";
import { MemoryBackend, RATE_LIMITS, rateLimit } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { TURNSTILE_TEST_SECRET_KEY } from "@/lib/security/turnstile-keys";

describe("isAllowedOrigin", () => {
  const site = "https://example.lk";
  it("accepts only the site origin in production", () => {
    expect(isAllowedOrigin("https://example.lk", site, false)).toBe(true);
    expect(isAllowedOrigin("https://evil.lk", site, false)).toBe(false);
    expect(isAllowedOrigin("http://example.lk", site, false)).toBe(false);
    expect(isAllowedOrigin("https://example.lk.evil.com", site, false)).toBe(false);
    expect(isAllowedOrigin(null, site, false)).toBe(false);
    expect(isAllowedOrigin("null", site, false)).toBe(false);
    expect(isAllowedOrigin("http://localhost:3000", site, false)).toBe(false);
  });
  it("also accepts localhost in development", () => {
    expect(isAllowedOrigin("http://localhost:3000", site, true)).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:4000", site, true)).toBe(true);
    expect(isAllowedOrigin("https://evil.lk", site, true)).toBe(false);
  });
});

describe("safeNextPath (open-redirect guard)", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/ta/checkout/abc?x=1", "/ta")).toBe("/ta/checkout/abc?x=1");
    expect(safeNextPath("/admin", "/en")).toBe("/admin");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil", "", "/\nx", undefined, 42])(
    "rejects %s",
    (value) => {
      expect(safeNextPath(value, "/ta")).toBe("/ta");
    },
  );
});

describe("rateLimit (in-memory backend)", () => {
  it("enforces every window and reports Retry-After", async () => {
    let now = 1_000_000;
    const store = new MemoryBackend(() => now);
    const { limit } = RATE_LIMITS.otpSend[0]; // 3 / 15 min
    for (let i = 0; i < limit; i++) expect((await rateLimit("otpSend", "k", store)).ok).toBe(true);
    const blocked = await rateLimit("otpSend", "k", store);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.retryAfter).toBeGreaterThan(0);
    expect((await rateLimit("otpSend", "other", store)).ok).toBe(true); // per identifier
    now += 15 * 60 * 1000 + 1;
    expect((await rateLimit("otpSend", "k", store)).ok).toBe(true); // window slid
  });

  it("applies the daily window for free downloads", async () => {
    let now = 0;
    const store = new MemoryBackend(() => now);
    let allowed = 0;
    for (let i = 0; i < 400; i++) {
      now += 2_100; // ~28/min: under the per-minute limit
      if ((await rateLimit("downloadFree", "ip", store)).ok) allowed++;
    }
    expect(allowed).toBe(300);
  });
});

describe("verifyTurnstile", () => {
  const fakeFetch = (body: object) => vi.fn(async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
  const deps = (body: object) => ({ fetch: fakeFetch(body), secret: "real-secret", expectedHostname: "example.lk" });
  const token = "x".repeat(40);

  it("passes when success, hostname and action all match", async () => {
    const res = await verifyTurnstile({ token, action: "contact" }, deps({ success: true, hostname: "example.lk", action: "contact" }));
    expect(res.ok).toBe(true);
  });
  it("fails on hostname mismatch", async () => {
    const res = await verifyTurnstile({ token, action: "contact" }, deps({ success: true, hostname: "evil.lk", action: "contact" }));
    expect(res).toEqual({ ok: false, reason: "hostname-mismatch" });
  });
  it("fails on action mismatch (token minted for another form)", async () => {
    const res = await verifyTurnstile({ token, action: "login" }, deps({ success: true, hostname: "example.lk", action: "contact" }));
    expect(res).toEqual({ ok: false, reason: "action-mismatch" });
  });
  it("fails when Cloudflare says no, or the token is missing", async () => {
    expect((await verifyTurnstile({ token, action: "login" }, deps({ success: false, "error-codes": ["timeout-or-duplicate"] }))).ok).toBe(
      false,
    );
    expect((await verifyTurnstile({ token: undefined, action: "login" }, deps({ success: true }))).ok).toBe(false);
  });
  it("skips hostname/action checks only for the official test secret", async () => {
    const res = await verifyTurnstile(
      { token, action: "login" },
      { fetch: fakeFetch({ success: true, hostname: "example.com", action: "" }), secret: TURNSTILE_TEST_SECRET_KEY },
    );
    expect(res.ok).toBe(true);
  });
});

describe("production env fail-fast", () => {
  it("lists every missing required variable", () => {
    expect(missingProductionVars({})).toEqual([...PRODUCTION_REQUIRED]);
    const all = Object.fromEntries(PRODUCTION_REQUIRED.map((k) => [k, "x"]));
    expect(missingProductionVars(all)).toEqual([]);
    expect(missingProductionVars({ ...all, AUTH_SECRET: "  " })).toEqual(["AUTH_SECRET"]);
  });
});
