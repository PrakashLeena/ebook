import { ADMIN_LOGIN_PATH } from "@/lib/auth/redirect";
import { isLang } from "@/shared/i18n/locales";

/**
 * Pure routing decisions for src/proxy.ts (unit-tested in tests/proxy-rules.test.ts).
 * docs/06-security.md §2: only /admin and /api/admin are gated (public users never log in), and
 * the proxy only checks for a session *cookie*; the real check is requireAdmin() on the server.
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
  "fonts",
  "images",
  "indexnow-key.txt",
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
  | { kind: "admin-login" }
  | { kind: "admin-page" }
  | { kind: "admin-api" }
  /** /{lang}/(paper|books)/{slug}: archived resources answer 410 Gone (docs/09 §B2). */
  | { kind: "resource-page"; slug: string };

export function decide(pathname: string): ProxyDecision {
  const segments = pathname.split("/").filter(Boolean);
  const [first = "", second = ""] = segments;

  if (first === "admin") {
    const path = `/${segments.join("/")}`;
    return path === ADMIN_LOGIN_PATH ? { kind: "admin-login" } : { kind: "admin-page" };
  }
  if (first === "api" && second === "admin") return { kind: "admin-api" };
  if (isReservedPath(pathname)) return { kind: "next" };
  if (!first) return { kind: "next" }; // "/"
  if (!isLang(first)) return { kind: "not-found" };
  const third = segments[2];
  if (segments.length === 3 && (second === "paper" || second === "books") && third && RESOURCE_SLUG_RE.test(third)) {
    return { kind: "resource-page", slug: third };
  }
  return { kind: "next" };
}

const RESOURCE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
