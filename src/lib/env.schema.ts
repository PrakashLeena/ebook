import { z } from "zod";
import { SITE_NAME } from "@/shared/brand";

/**
 * Env schemas (shared by src/lib/env.ts, src/lib/env.public.ts and tests).
 *
 * Values are format-checked whenever present. Most are optional so the app can be
 * built and developed phase by phase before every service exists; code that needs a
 * value calls `requireServerEnv("KEY")`, which throws a clear error if it is missing.
 */

/** Treat "" (e.g. `GOOGLE_CLIENT_ID=` in .env) as unset. */
const opt = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional());

const withDefault = <T extends z.ZodType>(schema: T, fallback: z.input<T>) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.default(fallback as never));

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: withDefault(z.url(), "http://localhost:3000"),
  NEXT_PUBLIC_CONTACT_EMAIL: withDefault(z.email(), "info@annek.tech"),
  NEXT_PUBLIC_R2_PUBLIC_BASE_URL: opt(z.url()),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: opt(z.string().min(1)),
});

export const serverEnvSchema = z.object({
  NODE_ENV: withDefault(z.enum(["development", "test", "production"]), "development"),

  // MongoDB
  MONGODB_URI: opt(z.string().regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://")),

  // Auth
  AUTH_SECRET: opt(z.string().min(32, "use `openssl rand -base64 32`")),
  AUTH_URL: opt(z.url()),
  AUTH_MOBILE_ORIGIN: opt(z.string().regex(/^[a-z][a-z0-9+.-]*:\/\/(?:\*\*)?$/i)),
  GOOGLE_CLIENT_ID: opt(z.string().min(1)),
  GOOGLE_CLIENT_SECRET: opt(z.string().min(1)),
  RESEND_API_KEY: opt(z.string().min(1)),
  EMAIL_FROM: withDefault(z.string().min(3), `${SITE_NAME} <no-reply@example.lk>`),
  ADMIN_EMAILS: withDefault(z.string(), "").transform((s) =>
    s
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  ),

  // Cloudflare R2
  R2_ACCOUNT_ID: opt(z.string().min(1)),
  R2_ACCESS_KEY_ID: opt(z.string().min(1)),
  R2_SECRET_ACCESS_KEY: opt(z.string().min(1)),
  /** Local testing only: point the S3 client at a local stub instead of Cloudflare (never set in production). */
  R2_ENDPOINT: opt(z.url()),
  R2_PUBLIC_BUCKET: withDefault(z.string().min(3), "ebook-public"),
  R2_PRIVATE_BUCKET: withDefault(z.string().min(3), "ebook-private"),
  R2_PRESIGN_GET_TTL: withDefault(z.coerce.number().int().min(60).max(120), 90),
  R2_PRESIGN_PUT_TTL: withDefault(z.coerce.number().int().min(60).max(3600), 600),

  // Turnstile
  TURNSTILE_SECRET_KEY: opt(z.string().min(1)),

  // PayHere
  PAYHERE_MODE: withDefault(z.enum(["sandbox", "live"]), "sandbox"),
  PAYHERE_MERCHANT_ID: opt(z.string().min(1)),
  PAYHERE_MERCHANT_SECRET: opt(z.string().min(1)),
  PAYHERE_CURRENCY: withDefault(z.literal("LKR"), "LKR"),

  // Vercel cron (Phase 7)
  CRON_SECRET: opt(z.string().min(16)),

  // docs/18 S7.3: "memory" once the Vercel Firewall rate-limit rules (docs/scaling.md) are live —
  // the hot public limits then stop writing to MongoDB; "mongo" (default) keeps the shared counter.
  RATE_LIMIT_PUBLIC_STORE: withDefault(z.enum(["mongo", "memory"]), "mongo"),

  // IndexNow (Bing, Yandex, Seznam) — optional; pings are skipped when unset (docs/09 §B8)
  INDEXNOW_KEY: opt(z.string().regex(/^[A-Za-z0-9-]{8,128}$/, "8–128 letters, digits or dashes")),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Parse or throw one readable error listing every bad variable (never the values). */
export function parseEnv<S extends z.ZodType>(schema: S, source: Record<string, string | undefined>, label: string): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid ${label} environment variables:\n${issues}`);
  }
  return result.data;
}
