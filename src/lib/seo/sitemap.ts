import "server-only";

import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";

import { LEGAL_LAST_UPDATED } from "@/content/legal";
import { connectDb } from "@/lib/db/connect";
import { McqSet, Resource } from "@/lib/db/models";
import { type Catalog, getCatalog } from "@/lib/db/queries/catalog";
import { defaultCategoryFor, categoriesFor } from "@/lib/db/queries/catalog";
import { PRACTICE_TAG, SITEMAP_TAG } from "@/lib/db/queries/tags";
import { GRADES, type Lang, LANGS, STREAMS } from "@/shared/i18n/locales";
import { isBuildPhase } from "@/lib/runtime";
import { isElaborations } from "@/shared/categories";
import { practiceUrl } from "@/shared/mcq";
import { absoluteUrl, canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";

import { hubCategories, hubYearParam, type YearScope, yearHubPath } from "./yearHub";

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
  label?: string;
  format?: string;
  updatedAt: string;
};

async function loadResources(): Promise<SitemapResource[]> {
  await connectDb();
  const docs = await Resource.find(
    { status: "published" },
    { slug: 1, medium: 1, isPaid: 1, subjectId: 1, categoryId: 1, level: 1, grade: 1, year: 1, term: 1, sourceId: 1, part: 1, updatedAt: 1, format: 1, title: 1, customTitle: 1 },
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
    label: d.customTitle?.en || d.title.en || d.slug,
    format: d.format ?? "pdf",
    updatedAt: (d as { updatedAt?: Date }).updatedAt?.toISOString() ?? "",
  }));
}

/** Every published resource, cached with the `sitemap` tag (admin actions revalidate it). */
const cachedResources = unstable_cache(loadResources, ["sitemap-resources-v2"], { tags: [SITEMAP_TAG], revalidate: 3600 });

type SitemapPractice = { slug: string; medium: Lang; updatedAt: string; subjectId?: string };

/** docs/18 S6: published MCQ practice pages are indexable (questions only, no answers). */
async function loadPractice(): Promise<SitemapPractice[]> {
  await connectDb();
  const sets = await McqSet.find({ status: "published" }, { slug: 1, medium: 1, subjectId: 1, updatedAt: 1 }).lean();
  return sets.map((s) => ({ slug: s.slug, medium: s.medium, subjectId: String(s.subjectId), updatedAt: (s as { updatedAt?: Date }).updatedAt?.toISOString() ?? "" }));
}
const cachedPractice = unstable_cache(loadPractice, ["sitemap-practice-v2"], { tags: [SITEMAP_TAG, PRACTICE_TAG], revalidate: 3600 });

export type SitemapData = { catalog: Catalog; resources: SitemapResource[]; practice?: SitemapPractice[] };

export async function getSitemapData(): Promise<SitemapData> {
  const catalog = await getCatalog();
  try {
    const [resources, practice] = await Promise.all([cachedResources(), cachedPractice()]);
    return { catalog, resources, practice };
  } catch (err) {
    if (!isBuildPhase()) throw err;
    return { catalog, resources: [] }; // build without MongoDB: refilled on the first revalidation
  }
}

/**
 * docs/18 S6 year hubs for one medium, newest year first, lastmod = newest file in the hub.
 * Same rule as the pages (free, hub categories, ≥ 1 file) so the sitemap never lists a 404.
 */
function yearHubEntries(catalog: Catalog, mine: SitemapResource[]): { path: string; key: string; lastModified?: string; year: number }[] {
  const lang = mine[0]?.medium;
  if (!lang) return [];
  const scopes: YearScope[] = [{ level: "al" }, { level: "ol" }, ...GRADES.map((grade) => ({ level: "grade" as const, grade }))];
  const out: { path: string; key: string; lastModified?: string; year: number }[] = [];
  for (const s of scopes) {
    const ids = new Set(hubCategories(catalog, s).map((c) => c.id));
    const byYear = new Map<number, string[]>();
    for (const r of mine) {
      if (r.isPaid || r.year == null || hubYearParam(String(r.year)) == null || r.level !== s.level || !ids.has(r.categoryId)) continue;
      if (s.level === "grade" && r.grade !== s.grade) continue;
      byYear.set(r.year, [...(byYear.get(r.year) ?? []), r.updatedAt]);
    }
    for (const [year, dates] of byYear) {
      out.push({ path: yearHubPath(lang, s, year), key: `year:${s.level}:${s.grade ?? ""}:${year}`, lastModified: latest(dates), year });
    }
  }
  return out.sort((a, b) => b.year - a.year);
}

type Entry = { lang: Lang; path: string; lastModified?: string; key: string; priority: number };

const latest = (dates: string[]) => (dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : undefined);

/**
 * All indexable URLs, one entry per language. `key` identifies "the same page" across languages,
 * so hreflang alternates list only equivalents that exist. Excludes drafts / archived (only
 * published resources are loaded), empty subject tabs (noindex) and non-canonical stream URLs.
 */
export function sitemapEntries({ catalog, resources, practice = [] }: SitemapData): Entry[] {
  const out: Entry[] = [];
  const valid = (slug: string, max = 200) => slug.length <= max && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  const subjects = new Set(catalog.subjects.map((s) => s.id));
  const categories = new Set(catalog.categories.map((c) => c.id));
  resources = resources.filter((r) => valid(r.slug) && subjects.has(r.subjectId) && categories.has(r.categoryId));
  practice = practice.filter((p) => valid(p.slug) && (!p.subjectId || subjects.has(p.subjectId)));
  const elabId = catalog.categories.find((c) => isElaborations(c.slug))?.id;

  for (const lang of LANGS) {
    const mine = resources.filter((r) => r.medium === lang);
    const newest = latest([...mine, ...practice.filter((p) => p.medium === lang)].map((r) => r.updatedAt));
    const page = (tail: string, priority: number, lastModified = newest) =>
      out.push({ lang, path: `/${lang}${tail}`, key: `page:${tail}`, priority, lastModified });

    page("", 1);
    // docs/18 S6: year hubs right after the home page, newest year first; the last two years rank higher.
    const hubs = yearHubEntries(catalog, mine);
    const top = hubs[0]?.year ?? 0;
    for (const h of hubs) out.push({ lang, path: h.path, key: h.key, lastModified: h.lastModified, priority: h.year >= top - 1 ? 0.85 : 0.7 });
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
      if (!subject.mediums.includes(lang) || !valid(subject.slug, 80)) continue;
      if (subject.level === "al" && !subject.streams.includes(canonicalStream(subject)!)) continue;
      const sets = practice.filter((p) => p.medium === lang && p.subjectId === subject.id);
      if (sets.length && subject.level !== "grade") {
        out.push({ lang, path: `${subjectUrl(lang, subject)}/practice`, key: `sets:${subject.id}`, priority: 0.7, lastModified: latest(sets.map((p) => p.updatedAt)) });
      }
      const own = mine.filter((r) => r.subjectId === subject.id && r.categoryId !== elabId);
      if (own.length === 0) continue;
      if (subject.level === "grade") {
        for (const g of GRADES) {
          const inGrade = own.filter((r) => r.grade === g);
          if (inGrade.length === 0 || !subject.grades.includes(g)) continue;
          const path = subjectUrl(lang, subject, { grade: g });
          out.push({ lang, path, key: `grade:${subject.id}:${g}`, priority: 0.7, lastModified: latest(inGrade.map((r) => r.updatedAt)) });
        }
        continue;
      }
      const stream = canonicalStream(subject);
      const def = defaultCategoryFor(categoriesFor(catalog, subject, stream), subject.level);
      for (const category of categoriesFor(catalog, subject, stream)) {
        if (!valid(category.slug, 80) || category.slug === "elaboration-books") continue;
        // Elaborations are a sign-in section (noindex); their teaser pages are listed below.
        if (isElaborations(category.slug)) continue;
        const inTab = own.filter((r) => r.categoryId === category.id);
        if (inTab.length === 0) continue;
        const path = subjectUrl(lang, subject, { categorySlug: category.slug, isDefaultCategory: category.id === def?.id });
        out.push({ lang, path, key: `subject:${subject.id}:${category.id}`, priority: 0.8, lastModified: latest(inTab.map((r) => r.updatedAt)) });
      }
    }

    for (const p of practice.filter((x) => x.medium === lang)) {
      out.push({ lang, path: practiceUrl(lang, p.slug), key: `practice:${p.slug}`, priority: 0.6, lastModified: p.updatedAt });
    }
    if (practice.some((x) => x.medium === lang)) page("/practice", 0.7, latest(practice.filter((x) => x.medium === lang).map((x) => x.updatedAt)));

    for (const r of mine) {
      const key = `res:${r.subjectId}:${r.categoryId}:${r.year ?? ""}:${r.grade ?? ""}:${r.term ?? ""}:${r.sourceId ?? ""}:${r.part}`;
      out.push({ lang, path: resourceUrl({ ...r, elaboration: r.categoryId === elabId }), key, priority: 0.6, lastModified: r.updatedAt });
    }
  }
  return [...new Map(out.map((e) => [e.path, e])).values()];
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
