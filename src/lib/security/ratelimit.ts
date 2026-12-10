import "server-only";

import { connectDb } from "@/lib/db/connect";
import { serverEnv } from "@/lib/env";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

/** "30 s" / "10 m" / "1 h" / "1 d". */
export type Duration = `${number} ${"s" | "m" | "h" | "d"}`;
type Window = { limit: number; window: Duration };

/**
 * docs/06-security.md §5. Every window must pass. There are no public accounts, so public
 * limits are keyed by hashed IP (and hashed email where the request names one).
 */
export const RATE_LIMITS = {
  downloadFree: [
    { limit: 30, window: "1 m" },
    { limit: 300, window: "1 d" },
  ], // per IP
  downloadPaid: [
    { limit: 10, window: "1 m" },
    { limit: 60, window: "1 d" },
  ], // per IP (each order is also capped at maxDownloadsPerPurchase)
  package: [
    { limit: 5, window: "10 m" },
    { limit: 30, window: "1 d" },
  ], // per IP
  checkout: [
    { limit: 10, window: "10 m" },
    { limit: 30, window: "1 d" },
  ], // per IP
  orderStatus: [{ limit: 60, window: "1 m" }], // per IP (return-page polling)
  resendLink: [{ limit: 3, window: "1 h" }], // per email + IP
  resendLinkIp: [{ limit: 10, window: "1 d" }], // per IP
  otpSend: [{ limit: 3, window: "15 m" }], // admin login: per email + IP
  otpSendIp: [{ limit: 10, window: "1 h" }], // admin login: per IP
  otpVerify: [{ limit: 5, window: "15 m" }], // per email
  otpStudentSend: [{ limit: 3, window: "15 m" }], // student email + IP
  otpStudentSendIp: [{ limit: 10, window: "1 h" }], // student OTP per IP
  saved: [{ limit: 60, window: "1 m" }], // save / unsave per student
  elabPosition: [{ limit: 30, window: "1 m" }], // video position saves per student
  elabFrameUser: [
    { limit: 40, window: "10 m" },
    { limit: 300, window: "1 d" },
  ], // elaboration frames per student (sha256 of id)
  elabFrameIp: [
    { limit: 60, window: "10 m" },
    { limit: 500, window: "1 d" },
  ], // elaboration frames per IP
  libraryPageUser5m: [{ limit: 60, window: "5 m" }], // pages per student
  libraryPageIp5m: [{ limit: 60, window: "5 m" }], // pages per IP
  libraryPageUserDay: [{ limit: 600, window: "1 d" }], // pages per student
  libraryPageIpDay: [{ limit: 600, window: "1 d" }], // pages per IP
  mobileApiRead: [
    { limit: 120, window: "1 m" },
    { limit: 1200, window: "1 d" },
  ], // public mobile catalog reads per IP
  practiceStart: [
    { limit: 20, window: "10 m" },
    { limit: 120, window: "1 d" },
  ], // MCQ practice attempts per IP (docs/18 S5)
  practiceSubmit: [
    { limit: 20, window: "10 m" },
    { limit: 150, window: "1 d" },
  ], // MCQ practice submits per IP
  contact: [{ limit: 3, window: "1 h" }], // per IP
  adminApi: [{ limit: 120, window: "1 m" }], // per admin
  notify: [{ limit: 60, window: "1 m" }], // per IP
  health: [{ limit: 30, window: "1 m" }], // per IP (uptime checks)
} as const satisfies Record<string, readonly Window[]>;

export type RateLimitName = keyof typeof RATE_LIMITS;
export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

export function durationMs(d: Duration): number {
  const match = /^(\d+) (s|m|h|d)$/.exec(d);
  if (!match) throw new Error(`Bad duration ${d}`);
  return Number(match[1]) * UNIT_MS[match[2] as keyof typeof UNIT_MS];
}

/** One counter document per key per fixed window; MongoDB's TTL monitor deletes it after `expiresAt`. */
export type RateLimitDoc = { _id: string; count: number; expiresAt: Date };

/** The two driver calls the limiter needs (a real `Collection<RateLimitDoc>` or a test fake). */
export interface RateLimitCollection {
  findOneAndUpdate(
    filter: { _id: string },
    update: { $inc: { count: number }; $setOnInsert: { expiresAt: Date } },
    options: { upsert: true; returnDocument: "after" },
  ): Promise<RateLimitDoc | null>;
  createIndex(spec: { expiresAt: 1 }, options: { expireAfterSeconds: 0; name: string }): Promise<string>;
}

export const RATE_LIMIT_COLLECTION = "ratelimits";

const isDuplicateKey = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;

/**
 * Fixed-window counter in MongoDB (no Redis). Per check: ONE atomic
 * findOneAndUpdate({ _id: key + windowStart }, { $inc: { count: 1 } }, { upsert: true }).
 * Works across serverless instances because the counter lives in the shared database.
 */
export class MongoRateLimiter {
  private indexReady: Promise<unknown> | undefined;

  constructor(
    private readonly collection: () => Promise<RateLimitCollection>,
    private readonly now: () => number = Date.now,
  ) {}

  async check(key: string, w: Window): Promise<RateLimitResult> {
    const col = await this.collection();
    // TTL index: created once per process (idempotent on the server).
    this.indexReady ??= col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl_expiresAt" }).catch((err: unknown) => {
      this.indexReady = undefined;
      console.error("ratelimit TTL index failed", err instanceof Error ? err.message : err);
    });
    await this.indexReady;

    const span = durationMs(w.window);
    const now = this.now();
    const windowStart = Math.floor(now / span) * span;
    const windowEnd = windowStart + span;
    const filter = { _id: `${key}:${windowStart}` };
    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowEnd) } };
    const options = { upsert: true, returnDocument: "after" } as const;

    let doc: RateLimitDoc | null;
    try {
      doc = await col.findOneAndUpdate(filter, update, options);
    } catch (err) {
      // Two first-hits racing on the same new _id: one upsert loses with E11000 — retry once (now an update).
      if (!isDuplicateKey(err)) throw err;
      doc = await col.findOneAndUpdate(filter, update, options);
    }
    if ((doc?.count ?? 1) <= w.limit) return { ok: true };
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
  }
}

/**
 * docs/18 S7.3: per-instance fixed-window counter in memory. Used as a pre-check in front of
 * MongoDB: one instance never sees more requests than all instances together, so a request this
 * counter rejects is over the limit for sure — and it costs no database write. Bounded size.
 */
export class MemoryRateLimiter {
  private readonly counts = new Map<string, { count: number; end: number }>();

  constructor(
    private readonly maxKeys = 5000,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string, w: Window): RateLimitResult {
    const span = durationMs(w.window);
    const now = this.now();
    const start = Math.floor(now / span) * span;
    const id = `${key}:${start}`;
    let entry = this.counts.get(id);
    if (!entry) {
      if (this.counts.size >= this.maxKeys) this.evict(now);
      entry = { count: 0, end: start + span };
      this.counts.set(id, entry);
    }
    entry.count += 1;
    return entry.count <= w.limit ? { ok: true } : { ok: false, retryAfter: Math.max(1, Math.ceil((entry.end - now) / 1000)) };
  }

  /** Drop expired windows; if still full, the oldest tenth (Map keeps insertion order). */
  private evict(now: number) {
    for (const [k, v] of this.counts) if (v.end <= now) this.counts.delete(k);
    if (this.counts.size < this.maxKeys) return;
    let n = Math.ceil(this.maxKeys / 10);
    for (const k of this.counts.keys()) {
      this.counts.delete(k);
      if (--n <= 0) break;
    }
  }

  get size() {
    return this.counts.size;
  }
}

/**
 * Hot public limits (docs/18 S7.3). With RATE_LIMIT_PUBLIC_STORE=memory they are enforced by the
 * Vercel Firewall rules globally plus the in-memory counter per instance — no MongoDB write.
 * Auth, checkout, payments, library and admin limits always use MongoDB.
 */
export const HOT_PUBLIC_LIMITS: ReadonlySet<RateLimitName> = new Set<RateLimitName>([
  "downloadFree",
  "practiceStart",
  "practiceSubmit",
  "mobileApiRead",
  "health",
]);

const memory = new MemoryRateLimiter();

let limiter: MongoRateLimiter | undefined;

function getLimiter(): MongoRateLimiter {
  limiter ??= new MongoRateLimiter(async () => {
    const conn = await connectDb();
    return conn.connection.db!.collection<RateLimitDoc>(RATE_LIMIT_COLLECTION) as unknown as RateLimitCollection;
  });
  return limiter;
}

/**
 * Check every window of a rule for an identifier (hashed IP, hashed email, admin id…).
 * Identifiers must already be hashed / non-PII — they become document ids.
 */
export async function rateLimit(
  name: RateLimitName,
  identifier: string,
  store?: Pick<MongoRateLimiter, "check">,
  opts: { memory?: Pick<MemoryRateLimiter, "check"> | null; publicStore?: "mongo" | "memory" } = {},
): Promise<RateLimitResult> {
  // Tests that pass their own store get no shared memory counter unless they ask for one.
  const mem = opts.memory !== undefined ? opts.memory : store ? null : memory;
  const keys = RATE_LIMITS[name].map((w, i) => ({ key: `${name}:${i}:${identifier}`, w }));
  const worstOf = (results: RateLimitResult[]) =>
    results.reduce<RateLimitResult>((worst, res) => (!res.ok && (worst.ok || res.retryAfter > worst.retryAfter) ? res : worst), { ok: true });

  if (mem) {
    const pre = worstOf(keys.map(({ key, w }) => mem.check(key, w)));
    if (!pre.ok) return pre; // over the limit on this instance alone → no database write
  }
  const publicStore = opts.publicStore ?? (store ? "mongo" : serverEnv().RATE_LIMIT_PUBLIC_STORE);
  if (mem && publicStore === "memory" && HOT_PUBLIC_LIMITS.has(name)) return { ok: true };

  const db = store ?? getLimiter();
  const results: RateLimitResult[] = [];
  for (const { key, w } of keys) results.push(await db.check(key, w));
  return worstOf(results);
}

/** 429 with Retry-After and a localized, friendly message. */
export function tooManyRequests(lang: Lang, retryAfter: number): Response {
  return Response.json(
    { error: t(lang, "tooManyRequests") },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
  );
}
