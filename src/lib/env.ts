import "server-only";

import { parseEnv, serverEnvSchema, type ServerEnv } from "./env.schema";

export { publicEnv } from "./env.public";
export type { PublicEnv, ServerEnv } from "./env.schema";

let cached: ServerEnv | undefined;

/** Server-only env, validated with Zod on first use (lazy so `next build` works without secrets). */
export function serverEnv(): ServerEnv {
  cached ??= parseEnv(serverEnvSchema, process.env, "server");
  return cached;
}

type OptionalKey = {
  [K in keyof ServerEnv]-?: undefined extends ServerEnv[K] ? K : never;
}[keyof ServerEnv];

/** Get an optional server var that a feature cannot work without; throws a clear error if unset. */
export function requireServerEnv<K extends OptionalKey>(key: K): NonNullable<ServerEnv[K]> {
  const value = serverEnv()[key];
  if (value === undefined || value === null) {
    throw new Error(`Missing required environment variable ${key} (see .env.example)`);
  }
  return value as NonNullable<ServerEnv[K]>;
}

/**
 * Production fail-fast (called from instrumentation.ts when the server starts, never during
 * `next build`). Development falls back to test keys / in-memory limiter / console email instead.
 */
export function assertProductionEnv(): void {
  const missing = missingProductionVars(process.env);
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
  }
  serverEnv(); // also validate formats
}

/** Variables the running production app cannot work without (grows with later phases). */
export const PRODUCTION_REQUIRED = [
  "NEXT_PUBLIC_SITE_URL",
  "MONGODB_URI",
  "AUTH_SECRET",
  "RESEND_API_KEY",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "NEXT_PUBLIC_R2_PUBLIC_BASE_URL",
  "PAYHERE_MERCHANT_ID",
  "PAYHERE_MERCHANT_SECRET",
  "CRON_SECRET",
] as const;

export function missingProductionVars(source: Record<string, string | undefined>): string[] {
  return PRODUCTION_REQUIRED.filter((key) => !source[key]?.trim());
}
