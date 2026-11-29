import "server-only";

import { createHash } from "node:crypto";

import { serverEnv } from "@/lib/env";
import { allowDevFallbacks } from "@/lib/runtime";

/** First value of x-forwarded-for (set by Vercel), else x-real-ip, else "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  const ip = first || headers.get("x-real-ip")?.trim() || "unknown";
  return ip.slice(0, 64);
}

/** sha256(ip + AUTH_SECRET) — raw IPs are never stored (docs/06-security.md §5). */
export function hashIp(ip: string): string {
  const secret = serverEnv().AUTH_SECRET;
  if (!secret && !allowDevFallbacks()) throw new Error("AUTH_SECRET is required to hash IPs");
  return createHash("sha256")
    .update(ip + (secret ?? "dev-only-ip-salt"))
    .digest("hex");
}
