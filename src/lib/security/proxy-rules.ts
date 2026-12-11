import { ADMIN_LOGIN_PATH } from "@/lib/auth/redirect";
import { isLang, type Lang } from "@/shared/i18n/locales";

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
  | { kind: "resource-page"; slug: string }
  /** A subject's Elaborations section: no session cookie → 307 to /{lang}/login?next=… (docs/14 R2). */
  | { kind: "student-page"; lang: Lang; next: string };

export function decide(pathname: string, search = ""): ProxyDecision {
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
  // docs/16 N2: the medium-wide Elaborations hub (/{lang}/elaborations?type=notes|video) is gated the same way.
  if (isElaborationsSection(segments) || (segments.length === 2 && second === "elaborations")) return { kind: "student-page", lang: first, next: elaborationsNext(pathname, search) };
  // docs/16 F4: profile-menu targets have loading.tsx skeletons; gate them here too so a signed-out
  // visitor still gets a real 307 instead of a streamed skeleton + client redirect.
  if (isStudentAreaPage(segments)) return { kind: "student-page", lang: first, next: `/${segments.join("/")}` };
  if (segments.length === 3 && (second === "paper" || second === "books") && third && RESOURCE_SLUG_RE.test(third)) {
    return { kind: "resource-page", slug: third };
  }
  return { kind: "next" };
}

const RESOURCE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** /{lang}/account · /{lang}/library · /{lang}/library/saved · /{lang}/library/{id} · /{lang}/library/elaboration/{id} */
function isStudentAreaPage(segments: string[]): boolean {
  const [, area, a, b] = segments;
  const id = (v?: string) => v != null && /^[0-9a-f]{24}$/i.test(v);
  if (area === "account") return segments.length === 2;
  if (area !== "library") return false;
  if (segments.length === 2) return true;
  if (segments.length === 3) return a === "saved" || id(a);
  return segments.length === 4 && a === "elaboration" && id(b);
}

/** /{lang}/al/{stream}/{subject}/elaborations · /{lang}/ol/{subject}/elaborations · /{lang}/grade/{n}/{subject}/elaborations */
function isElaborationsSection(segments: string[]): boolean {
  if (segments.at(-1) !== "elaborations") return false;
  const [, level, ...rest] = segments;
  const slugs = rest.slice(0, -1);
  if (!slugs.every((s) => RESOURCE_SLUG_RE.test(s))) return false;
  return (level === "al" && slugs.length === 2) || (level === "ol" && slugs.length === 1) || (level === "grade" && slugs.length === 2);
}

/** The login `next`: the section path plus only the validated ?type=video / ?year=… (as the page itself builds it). */
function elaborationsNext(pathname: string, search: string): string {
  const q = new URLSearchParams(search);
  const out = new URLSearchParams();
  const type = q.get("type");
  if (type === "video" || type === "notes") out.set("type", type); // an explicit `notes` is kept too (docs/20 U5)
  const year = Number(q.get("year"));
  if (Number.isInteger(year) && year >= 1990 && year <= 2100) out.set("year", String(year));
  const s = out.toString();
  return s ? `${pathname}?${s}` : pathname;
}
