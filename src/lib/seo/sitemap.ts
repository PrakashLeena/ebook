import "server-only";

import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";

import { LEGAL_LAST_UPDATED } from "@/content/legal";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { type Catalog, getCatalog } from "@/lib/db/queries/catalog";
import { defaultCategoryFor, categoriesFor } from "@/lib/db/queries/catalog";
import { SITEMAP_TAG } from "@/lib/db/queries/tags";
import { GRADES, type Lang, LANGS, STREAMS } from "@/shared/i18n/locales";
import { isBuildPhase } from "@/lib/runtime";
import { isElaborations } from "@/shared/categories";
import { absoluteUrl, canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";

import { HREFLANG } from "./resource";

/** URLs per sitemap file (Google allows 50 000; smaller files regenerate faster). */
export const SITEMAP_CHUNK = 10_000;

type SitemapResource = {
  slug: string;
  medium: Lang;
  isPaid: boolean;
  subjectId: string;
  categoryId: string;
  level: string;
  grade?: number;
  year?: number;
  term?: number;
  sourceId?: string;
  part: string;
  updatedAt: string;
};

async function loadResources(): Promise<SitemapResource[]> {
  await connectDb();
  const docs = await Resource.find(
    { status: "published" },
    { slug: 1, medium: 1, isPaid: 1, subjectId: 1, categoryId: 1, level: 1, grade: 1, year: 1, term: 1, sourceId: 1, part: 1, updatedAt: 1 },
  ).lean();
  return docs.map((d) => ({
    slug: d.slug,
    medium: d.medium,
    isPaid: d.isPaid,
    subjectId: String(d.subjectId),
    categoryId: String(d.categoryId),
    level: d.level,
    grade: d.grade ?? undefined,
    year: d.year ?? undefined,
    term: d.term ?? undefined,
    sourceId: d.sourceId ? String(d.sourceId) : undefined,
    part: d.part,
    updatedAt: ((d as { updatedAt?: Date }).updatedAt ?? new Date()).toISOString(),
  }));
}

/** Every published resource, cached with the `sitemap` tag (admin actions revalidate it). */
const cachedResources = unstable_cache(loadResources, ["sitemap-resources-v1"], { tags: [SITEMAP_TAG], revalidate: 3600 });

export type SitemapData = { catalog: Catalog; resources: SitemapResource[] };

export async function getSitemapData(): Promise<SitemapData> {
  const catalog = await getCatalog();
  try {
    return { catalog, resources: await cachedResources() };
  } catch (err) {
    if (!isBuildPhase()) throw err;
    return { catalog, resources: [] }; // build without MongoDB: refilled on the first revalidation
  }
}

type Entry = { lang: Lang; path: string; lastModified?: string; key: string; priority: number };

const latest = (dates: string[]) => (dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : undefined);

/**
 * All indexable URLs, one entry per language. `key` identifies "the same page" across languages,
 * so hreflang alternates list only equivalents that exist. Excludes drafts / archived (only
 * published resources are loaded), empty subject tabs (noindex) and non-canonical stream URLs.
 */
export function sitemapEntries({ catalog, resources }: SitemapData): Entry[] {
  const out: Entry[] = [];
  const newest = latest(resources.map((r) => r.updatedAt));
  const elabId = catalog.categories.find((c) => isElaborations(c.slug))?.id;

  for (const lang of LANGS) {
    const mine = resources.filter((r) => r.medium === lang);
    const page = (tail: string, priority: number, lastModified = newest) =>
      out.push({ lang, path: `/${lang}${tail}`, key: `page:${tail}`, priority, lastModified });

    page("", 1);
    page("/al", 0.9);
    page("/al/past-papers", 0.85);
    for (const s of STREAMS) page(`/al/${s}`, 0.8);
    page("/ol", 0.9);
    page("/ol/past-papers", 0.85);
    page("/grade", 0.9);
    for (const g of GRADES) page(`/grade/${g}`, 0.7);
    if (mine.some((r) => r.isPaid && r.categoryId !== elabId)) page("/books", 0.6);
    page("/contact", 0.3);
    for (const legal of ["/terms", "/privacy", "/refund-policy"]) page(legal, 0.2, `${LEGAL_LAST_UPDATED}T00:00:00.000Z`);

    // Subject tabs with content (A/L canonical stream, O/L) and grade × subject pages.
    for (const subject of catalog.subjects) {
      if (!subject.mediums.includes(lang)) continue;
      const own = mine.filter((r) => r.subjectId === subject.id);
      if (own.length === 0) continue;
      if (subject.level === "grade") {
        for (const g of GRADES) {
          const inGrade = own.filter((r) => r.grade === g);
          if (inGrade.length === 0) continue;
          const path = subjectUrl(lang, subject, { grade: g });
          out.push({ lang, path, key: `grade:${subject.id}:${g}`, priority: 0.7, lastModified: latest(inGrade.map((r) => r.updatedAt)) });
        }
        continue;
      }
      const stream = canonicalStream(subject);
      const def = defaultCategoryFor(categoriesFor(catalog, subject, stream), subject.level);
      for (const category of catalog.categories) {
        // Elaborations are a sign-in section (noindex); their teaser pages are listed below.
        if (isElaborations(category.slug)) continue;
        const inTab = own.filter((r) => r.categoryId === category.id);
        if (inTab.length === 0) continue;
        const path = subjectUrl(lang, subject, { categorySlug: category.slug, isDefaultCategory: category.id === def?.id });
        out.push({ lang, path, key: `subject:${subject.id}:${category.id}`, priority: 0.8, lastModified: latest(inTab.map((r) => r.updatedAt)) });
      }
    }

    for (const r of mine) {
      const key = `res:${r.subjectId}:${r.categoryId}:${r.year ?? ""}:${r.grade ?? ""}:${r.term ?? ""}:${r.sourceId ?? ""}:${r.part}`;
      out.push({ lang, path: resourceUrl({ ...r, elaboration: r.categoryId === elabId }), key, priority: 0.6, lastModified: r.updatedAt });
    }
  }
  return out;
}

/** One language's entries as a MetadataRoute.Sitemap chunk, with hreflang alternates. */
export function sitemapChunk(entries: Entry[], lang: Lang, chunk: number, site: string): MetadataRoute.Sitemap {
  const byKey = new Map<string, Entry[]>();
  for (const e of entries) byKey.set(e.key, [...(byKey.get(e.key) ?? []), e]);
  return entries
    .filter((e) => e.lang === lang)
    .slice(chunk * SITEMAP_CHUNK, (chunk + 1) * SITEMAP_CHUNK)
    .map((e) => {
      const same = byKey.get(e.key) ?? [e];
      const languages = Object.fromEntries(same.map((s) => [HREFLANG[s.lang], absoluteUrl(site, s.path)]));
      return {
        url: absoluteUrl(site, e.path),
        ...(e.lastModified ? { lastModified: e.lastModified } : {}),
        priority: e.priority,
        ...(same.length > 1 ? { alternates: { languages } } : {}),
      };
    });
}

/** Sitemap ids: "ta-0", "ta-1", … "en-0", "si-0" (at least one per language). */
export function sitemapIds(entries: Entry[]): string[] {
  return LANGS.flatMap((lang) => {
    const n = Math.max(1, Math.ceil(entries.filter((e) => e.lang === lang).length / SITEMAP_CHUNK));
    return Array.from({ length: n }, (_, i) => `${lang}-${i}`);
  });
}

export function parseSitemapId(id: string): { lang: Lang; chunk: number } | null {
  const m = /^(ta|en|si)-(\d{1,4})$/.exec(id);
  return m ? { lang: m[1] as Lang, chunk: Number(m[2]) } : null;
}
