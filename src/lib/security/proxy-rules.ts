import { isLang, type Lang } from "@/lib/i18n/locales";

/**
 * Pure routing decisions for src/proxy.ts (unit-tested in tests/proxy-rules.test.ts).
 * docs/06-security.md §2: the proxy only checks for a session *cookie*; the real role check is
 * requireAdmin()/requireUser() on the server.
 */

/** First segments that are never treated as a language. */
const RESERVED_FIRST_SEGMENTS = new Set([
  "api",
  "admin",
  "_next",
  "sitemap.xml",
  "sitemap",
  "robots.txt",
  "manifest.webmanifest",
  "favicon.ico",
  "icons",
  "og",
]);

/** Metadata-route prefixes (icon.png, icon0.svg, apple-icon.png, opengraph-image, twitter-image…). */
const RESERVED_PREFIXES = ["icon", "apple-icon", "opengraph-image", "twitter-image"];

/** Paths the "unknown first segment → 404" rewrite must never touch. */
export function isReservedPath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0] ?? "";
  if (RESERVED_FIRST_SEGMENTS.has(first)) return true;
  if (RESERVED_PREFIXES.some((p) => first.startsWith(p))) return true;
  // Any path whose last segment has a file extension (static files from /public, images, fonts…).
  const last = segments.at(-1) ?? "";
  return /\.[a-z0-9]{1,12}$/i.test(last);
}

export type ProxyDecision =
  | { kind: "next" }
  | { kind: "not-found" }
  | { kind: "admin-page" }
  | { kind: "admin-api" }
  | { kind: "user-page"; lang: Lang };

export function decide(pathname: string): ProxyDecision {
  const segments = pathname.split("/").filter(Boolean);
  const [first = "", second = ""] = segments;

  if (first === "admin") return { kind: "admin-page" };
  if (first === "api" && second === "admin") return { kind: "admin-api" };
  if (isReservedPath(pathname)) return { kind: "next" };
  if (!first) return { kind: "next" }; // "/"
  if (!isLang(first)) return { kind: "not-found" };
  if (second === "account" || second === "checkout") return { kind: "user-page", lang: first };
  return { kind: "next" };
}

/** Where a logged-out visitor is sent: /{lang}/login?next=<path+query>. */
export function loginRedirectPath(lang: Lang, pathWithQuery: string): string {
  return `/${lang}/login?next=${encodeURIComponent(pathWithQuery)}`;
}
