/**
 * Public URL builders (docs/09 §B1). `resourceUrl()` is the ONLY place resource URLs are built.
 * Pure functions — safe in server and client code, unit-tested in tests/urls.test.ts.
 */
import type { Lang, Level, Stream } from "./i18n/locales";

/** What a resource URL needs. The page language is always the resource's medium. */
export type ResourceUrlInput = { slug: string; medium: Lang; isPaid: boolean; elaboration?: boolean };

/**
 * Paid items live in the store (`/books/…`, guest checkout); everything else is a free paper
 * page (`/paper/…`). Flat URLs: a paper shared by several streams has exactly one URL, and
 * catalog edits never change it.
 */
export function resourceUrl(r: ResourceUrlInput): string {
  // Elaborations (free or paid) have their own public teaser page (docs/13 B4, docs/14 R2).
  if (r.elaboration) return `/${r.medium}/elaboration/${r.slug}`;
  return `/${r.medium}/${r.isPaid ? "books" : "paper"}/${r.slug}`;
}

/** The (noindex) elaboration viewer: HTML notes / videos in a sandboxed frame (docs/14 R5.2). */
export const elaborationViewerUrl = (lang: Lang, id: string) => `/${lang}/library/elaboration/${id}`;

/** Absolute URL for metadata, sitemaps, JSON-LD and IndexNow. */
export function absoluteUrl(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/+$/, "")}${path === "/" ? "/" : path}`;
}

/** Enough of a catalog subject to build its page URL. */
export type SubjectUrlInput = { slug: string; level: Level; streams: Stream[]; primaryStream?: Stream };

/** Canonical stream of an A/L subject (shared subjects such as ICT have several). */
export const canonicalStream = (s: SubjectUrlInput): Stream | undefined => s.primaryStream ?? s.streams[0];

/**
 * Subject page (optionally a non-default category tab). A/L uses the canonical stream; grade
 * pages take the category as a filter chip (?category=…), not a path segment.
 */
export function subjectUrl(
  lang: Lang,
  s: SubjectUrlInput,
  opts: { grade?: number; categorySlug?: string; isDefaultCategory?: boolean; stream?: Stream } = {},
): string {
  const tab = opts.categorySlug && !opts.isDefaultCategory ? `/${opts.categorySlug}` : "";
  if (s.level === "al") return `/${lang}/al/${opts.stream ?? canonicalStream(s)}/${s.slug}${tab}`;
  if (s.level === "ol") return `/${lang}/ol/${s.slug}${tab}`;
  const base = `/${lang}/grade/${opts.grade}/${s.slug}`;
  return opts.categorySlug && !opts.isDefaultCategory ? `${base}?category=${opts.categorySlug}` : base;
}
