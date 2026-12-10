import { describe, expect, it, vi } from "vitest";

import { safeNextPath } from "@/lib/auth/redirect";
import { missingProductionVars, PRODUCTION_REQUIRED } from "@/lib/env";
import { isAllowedOrigin } from "@/lib/security/origin";
import {
  HOT_PUBLIC_LIMITS,
  MemoryRateLimiter,
  MongoRateLimiter,
  RATE_LIMITS,
  rateLimit,
  type RateLimitCollection,
  type RateLimitDoc,
} from "@/lib/security/ratelimit";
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

/**
 * In-memory stand-in for the `ratelimits` collection with MongoDB's semantics: atomic
 * $inc + $setOnInsert upsert, and a TTL monitor (sweep) that deletes docs once expiresAt passed.
 */
class FakeRateLimitCollection implements RateLimitCollection {
  docs = new Map<string, RateLimitDoc>();
  indexes: { spec: object; options: object }[] = [];
  async findOneAndUpdate(filter: { _id: string }, update: { $inc: { count: number }; $setOnInsert: { expiresAt: Date } }) {
    const doc = this.docs.get(filter._id) ?? { _id: filter._id, count: 0, expiresAt: update.$setOnInsert.expiresAt };
    doc.count += update.$inc.count;
    this.docs.set(filter._id, doc);
    return { ...doc };
  }
  async createIndex(spec: { expiresAt: 1 }, options: { expireAfterSeconds: 0; name: string }) {
    this.indexes.push({ spec, options });
    return options.name;
  }
  /** What mongod's TTL monitor does (roughly every 60 s). */
  sweep(now: number) {
    for (const [id, doc] of this.docs) if (doc.expiresAt.getTime() <= now) this.docs.delete(id);
  }
}

describe("rateLimit (MongoDB fixed window)", () => {
  const setup = (start: number) => {
    let now = start;
    const col = new FakeRateLimitCollection();
    const store = new MongoRateLimiter(async () => col, () => now);
    return { col, store, advance: (ms: number) => (now += ms), now: () => now };
  };

  it("enforces every window and reports Retry-After", async () => {
    const { store, advance } = setup(15 * 60 * 1000 * 1000); // aligned to a window start
    const { limit } = RATE_LIMITS.otpSend[0]; // 3 / 15 min
    for (let i = 0; i < limit; i++) expect((await rateLimit("otpSend", "k", store)).ok).toBe(true);
    const blocked = await rateLimit("otpSend", "k", store);
    expect(blocked).toEqual({ ok: false, retryAfter: 15 * 60 });
    expect((await rateLimit("otpSend", "other", store)).ok).toBe(true); // per identifier
    advance(15 * 60 * 1000); // next fixed window
    expect((await rateLimit("otpSend", "k", store)).ok).toBe(true);
  });

  it("applies the daily window for free downloads", async () => {
    const { store, advance } = setup(0);
    let allowed = 0;
    for (let i = 0; i < 400; i++) {
      advance(2_100); // ~28/min: under the per-minute limit
      if ((await rateLimit("downloadFree", "ip", store)).ok) allowed++;
    }
    expect(allowed).toBe(300);
  });

  it("creates the TTL index once and stamps each counter with its window end", async () => {
    const { col, store } = setup(1_000_000_000_000);
    await rateLimit("checkout", "ip-hash", store);
    await rateLimit("checkout", "ip-hash", store);
    expect(col.indexes).toEqual([{ spec: { expiresAt: 1 }, options: { expireAfterSeconds: 0, name: "ttl_expiresAt" } }]);
    const tenMin = 10 * 60 * 1000;
    const doc = [...col.docs.values()].find((d) => d._id.startsWith("checkout:0:ip-hash:"))!;
    const windowStart = Math.floor(1_000_000_000_000 / tenMin) * tenMin;
    expect(doc._id).toBe(`checkout:0:ip-hash:${windowStart}`);
    expect(doc.expiresAt.getTime()).toBe(windowStart + tenMin);
    expect(doc.count).toBe(2);
  });

  it("TTL: expired counters are deleted, and a deleted counter starts again from zero", async () => {
    const { col, store, advance, now } = setup(60 * 60 * 1000 * 500);
    for (let i = 0; i < 3; i++) await rateLimit("contact", "ip", store); // 3 / 1 h
    expect((await rateLimit("contact", "ip", store)).ok).toBe(false);
    col.sweep(now()); // still inside the window → kept
    expect(col.docs.size).toBe(1);
    advance(60 * 60 * 1000);
    col.sweep(now()); // window over → TTL monitor removes it
    expect(col.docs.size).toBe(0);
    expect((await rateLimit("contact", "ip", store)).ok).toBe(true);
  });

  it("retries once when two first hits race on the same new counter (E11000)", async () => {
    const col = new FakeRateLimitCollection();
    let calls = 0;
    const racy: RateLimitCollection = {
      createIndex: col.createIndex.bind(col),
      findOneAndUpdate: async (f, u) => {
        if (calls++ === 0) throw Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
        return col.findOneAndUpdate(f, u);
      },
    };
    const store = new MongoRateLimiter(async () => racy, () => 0);
    expect((await rateLimit("contact", "ip", store)).ok).toBe(true);
    expect(calls).toBe(2);
  });
});

describe("rateLimit memory pre-check (docs/18 S7.3)", () => {
  it("rejects on the instance alone without touching MongoDB once over the limit", async () => {
    const col = new FakeRateLimitCollection();
    let writes = 0;
    const counted: RateLimitCollection = { createIndex: col.createIndex.bind(col), findOneAndUpdate: (f, u) => (writes++, col.findOneAndUpdate(f, u)) };
    const store = new MongoRateLimiter(async () => counted, () => 0);
    const memory = new MemoryRateLimiter(100, () => 0);
    const [{ limit }] = RATE_LIMITS.contact;
    for (let i = 0; i < limit; i++) expect((await rateLimit("contact", "ip", store, { memory })).ok).toBe(true);
    const before = writes;
    const blocked = await rateLimit("contact", "ip", store, { memory });
    expect(blocked.ok).toBe(false);
    expect(writes).toBe(before); // no database write for a request the instance already rejects
  });

  it("never rejects what MongoDB would allow (other instances do not count here)", async () => {
    const store = new MongoRateLimiter(async () => new FakeRateLimitCollection(), () => 0);
    const memory = new MemoryRateLimiter(100, () => 0);
    expect((await rateLimit("contact", "a", store, { memory })).ok).toBe(true);
    expect((await rateLimit("contact", "b", store, { memory })).ok).toBe(true);
  });

  it("hot public limits skip MongoDB in memory mode; auth/checkout never do", async () => {
    let writes = 0;
    const col = new FakeRateLimitCollection();
    const counted: RateLimitCollection = { createIndex: col.createIndex.bind(col), findOneAndUpdate: (f, u) => (writes++, col.findOneAndUpdate(f, u)) };
    const store = new MongoRateLimiter(async () => counted, () => 0);
    const memory = new MemoryRateLimiter(100, () => 0);
    expect(HOT_PUBLIC_LIMITS.has("downloadFree")).toBe(true);
    expect(HOT_PUBLIC_LIMITS.has("checkout")).toBe(false);
    expect(HOT_PUBLIC_LIMITS.has("otpSend")).toBe(false);
    await rateLimit("downloadFree", "ip", store, { memory, publicStore: "memory" });
    expect(writes).toBe(0);
    await rateLimit("checkout", "ip", store, { memory, publicStore: "memory" });
    expect(writes).toBe(RATE_LIMITS.checkout.length);
  });

  it("stays bounded and resets with the window", () => {
    let now = 0;
    const memory = new MemoryRateLimiter(10, () => now);
    for (let i = 0; i < 50; i++) memory.check(`k${i}`, { limit: 1, window: "1 m" });
    expect(memory.size).toBeLessThanOrEqual(10);
    expect(memory.check("x", { limit: 1, window: "1 m" }).ok).toBe(true);
    expect(memory.check("x", { limit: 1, window: "1 m" }).ok).toBe(false);
    now = 60_000;
    expect(memory.check("x", { limit: 1, window: "1 m" }).ok).toBe(true);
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
