import "server-only";

import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { serverEnv } from "@/lib/env";
import type { Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";
import { allowDevFallbacks, warnOnce } from "@/lib/runtime";

type Window = { limit: number; window: Duration };

/** docs/06-security.md §5. Every window must pass. */
export const RATE_LIMITS = {
  downloadFree: [
    { limit: 30, window: "1 m" },
    { limit: 300, window: "1 d" },
  ],
  downloadPaid: [{ limit: 10, window: "1 m" }],
  package: [
    { limit: 5, window: "10 m" },
    { limit: 30, window: "1 d" },
  ],
  otpSend: [{ limit: 3, window: "15 m" }],
  otpVerify: [{ limit: 5, window: "15 m" }],
  checkout: [{ limit: 10, window: "10 m" }],
  contact: [{ limit: 3, window: "1 h" }],
  adminApi: [{ limit: 120, window: "1 m" }],
  notify: [{ limit: 60, window: "1 m" }],
} as const satisfies Record<string, readonly Window[]>;

export type RateLimitName = keyof typeof RATE_LIMITS;
export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

const UNIT_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

export function durationMs(d: Duration): number {
  const match = /^(\d+)\s?(ms|s|m|h|d)$/.exec(d);
  if (!match) throw new Error(`Bad duration ${d}`);
  return Number(match[1]) * UNIT_MS[match[2] as keyof typeof UNIT_MS];
}

/** Store backend: Upstash in production, in-memory sliding window in development. */
interface Backend {
  check(key: string, w: Window): Promise<RateLimitResult>;
}

/** In-memory sliding-window log. Dev only: does not work across serverless instances. */
export class MemoryBackend implements Backend {
  private hits = new Map<string, number[]>();
  constructor(private now: () => number = Date.now) {}

  async check(key: string, w: Window): Promise<RateLimitResult> {
    const span = durationMs(w.window);
    const now = this.now();
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > now - span);
    if (recent.length >= w.limit) {
      this.hits.set(key, recent);
      return { ok: false, retryAfter: Math.max(1, Math.ceil((recent[0] + span - now) / 1000)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { ok: true };
  }
}

class UpstashBackend implements Backend {
  private limiters = new Map<string, Ratelimit>();
  constructor(private redis: Redis) {}

  async check(key: string, w: Window): Promise<RateLimitResult> {
    const id = `${w.limit}/${w.window}`;
    let limiter = this.limiters.get(id);
    if (!limiter) {
      limiter = new Ratelimit({
        redis: this.redis,
        limiter: Ratelimit.slidingWindow(w.limit, w.window),
        prefix: `rl:${id}`,
        analytics: false,
      });
      this.limiters.set(id, limiter);
    }
    const res = await limiter.limit(key);
    return res.success ? { ok: true } : { ok: false, retryAfter: Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) };
  }
}

let backend: Backend | undefined;

/** Pick the store once. Production without Upstash is a startup error (see assertProductionEnv). */
function getBackend(): Backend {
  if (backend) return backend;
  const env = serverEnv();
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    backend = new UpstashBackend(new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }));
  } else if (!allowDevFallbacks()) {
    throw new Error("UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are required in production");
  } else {
    warnOnce("ratelimit", "Upstash not configured — using an in-memory rate limiter (development only).");
    backend = new MemoryBackend();
  }
  return backend;
}

/**
 * Check every window of a rule for an identifier (hashed IP, user id, email…).
 * `name` keys come from RATE_LIMITS; identifiers must already be hashed / non-PII where possible.
 */
export async function rateLimit(name: RateLimitName, identifier: string, store: Backend = getBackend()): Promise<RateLimitResult> {
  let worst: RateLimitResult = { ok: true };
  for (const [i, w] of RATE_LIMITS[name].entries()) {
    const res = await store.check(`${name}:${i}:${identifier}`, w);
    if (!res.ok && (worst.ok || res.retryAfter > worst.retryAfter)) worst = res;
  }
  return worst;
}

/** 429 with Retry-After and a localized, friendly message. */
export function tooManyRequests(lang: Lang, retryAfter: number): Response {
  return Response.json(
    { error: t(lang, "tooManyRequests") },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
  );
}
