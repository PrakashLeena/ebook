import "server-only";

import { Types } from "mongoose";
import type { Metadata } from "next";

import { examYearKeywords, LEVEL_KEYWORDS, metaKeywords, pick } from "@/config/seo";
import { type Catalog, type CatalogCategory, getCatalog, getCategoryResources, getResourceStats, type HubItem } from "@/lib/db/queries";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { isAlwaysFreeCategory } from "@/shared/categories";
import { subjectUrl } from "@/shared/urls";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { countPapers } from "@/shared/papers";
import { pageMetadata } from "./pageMeta";
import { MAX_DESCRIPTION } from "./resource";

/**
 * docs/18 S6 year hubs: /[lang]/al/past-papers/[year], /[lang]/ol/past-papers/[year] and
 * /[lang]/grade/[g]/[year]. A hub exists only while ≥ 1 free paper of that year is published, so it
 * appears (and drops out) with the data — no admin step. Built from the cached category lists and
 * resource stats: no extra queries.
 */
export type YearScope = { level: "al" | "ol"; grade?: undefined } | { level: "grade"; grade: number };

export const MIN_HUB_YEAR = 1990;
export const MAX_HUB_YEAR = 2100;

/** "2025" → 2025, anything else → null (not a year hub URL). */
export function hubYearParam(value: string): number | null {
  if (!/^\d{4}$/.test(value)) return null;
  const y = Number(value);
  return y >= MIN_HUB_YEAR && y <= MAX_HUB_YEAR ? y : null;
}

/** The hub's parent list and the hub itself. */
export function yearHubPath(lang: Lang, s: YearScope, year?: number): string {
  const base = s.level === "grade" ? `/${lang}/grade/${s.grade}` : `/${lang}/${s.level}/past-papers`;
  return year == null ? base : `${base}/${year}`;
}

/** A/L, O/L: the past-papers category. Grades: every always-free paper category (term, model, …). */
export function hubCategories(catalog: Catalog, s: YearScope): CatalogCategory[] {
  return catalog.categories.filter((c) =>
    s.level === "grade" ? c.levels.includes("grade") && isAlwaysFreeCategory(c.slug) : c.slug === "past-papers" && c.levels.includes(s.level),
  );
}

/** Years that have a hub, newest first, with their file count. */
export async function hubYears(lang: Lang, s: YearScope, catalog?: Catalog): Promise<{ year: number; files: number }[]> {
  const cat = catalog ?? (await getCatalog());
  const ids = new Set(hubCategories(cat, s).map((c) => c.id));
  const counts = new Map<number, number>();
  for (const row of await getResourceStats(s.level, lang)) {
    if (row.isPaid || row.year == null || !ids.has(row.categoryId)) continue;
    if (s.level === "grade" && row.grade !== s.grade) continue;
    counts.set(row.year, (counts.get(row.year) ?? 0) + row.papers); // question papers only (docs/20 U1)
  }
  return [...counts].map(([year, files]) => ({ year, files })).sort((a, b) => b.year - a.year);
}

/** Every free paper of that year in scope (any subject), sorted like the subject lists. */
export async function yearHubItems(lang: Lang, s: YearScope, year: number, catalog: Catalog): Promise<HubItem[]> {
  const lists = await Promise.all(hubCategories(catalog, s).map((c) => getCategoryResources(c.id, lang)));
  return lists
    .flat()
    .filter((r) => r.level === s.level && r.year === year && !r.isPaid && (s.level !== "grade" || r.grade === s.grade));
}

/** "A/L" / "O/L" / "Grade 7" in the page language. */
export const scopeName = (lang: Lang, s: YearScope) => (s.level === "grade" ? GRADE_LABEL(s.grade)[lang] : LEVEL_SHORT[s.level][lang]);

/** Title (also the H1) — year first, then level, type, "PDF", all subjects, medium. */
export function yearHubTitle(lang: Lang, s: YearScope, year: number, mediumLabel: string): string {
  return s.level === "grade"
    ? tf(lang, "seoTitleYearHubGrade", { year, grade: scopeName(lang, s), medium: mediumLabel })
    : tf(lang, "seoTitleYearHub", { year, level: scopeName(lang, s), medium: mediumLabel });
}

/** ≤ 155 chars: count, marking schemes if any, as many subject names as fit. */
export function yearHubDescription(lang: Lang, s: YearScope, year: number, items: Pick<HubItem, "part">[], subjects: string[]): string {
  const vars = {
    count: countPapers(items),
    year,
    level: scopeName(lang, s),
    medium: MEDIUM_LABEL[lang][lang],
    schemes: items.some((i) => i.part === "marking-scheme") ? t(lang, "seoWithMarkingSchemes") : "",
  };
  for (let n = subjects.length; n >= 1; n--) {
    const list = subjects.slice(0, n).join(", ") + (n < subjects.length ? ` +${subjects.length - n}` : "");
    const text = tf(lang, "seoDescYearHub", { ...vars, subjects: list });
    if (text.length <= MAX_DESCRIPTION) return text;
  }
  return tf(lang, "seoDescYearHub", { ...vars, subjects: "" }).slice(0, MAX_DESCRIPTION);
}

export type YearHubData = {
  lang: Lang;
  scope: YearScope;
  year: number;
  catalog: Catalog;
  items: HubItem[];
  years: { year: number; files: number }[];
  /** Subjects in catalog order that have papers this year. */
  subjects: Catalog["subjects"];
  path: string;
  /** Hub of the same year in the other mediums, where it exists. */
  langPaths: Partial<Record<Lang, string>>;
};

/** null → no free paper of that year (the page 404s; the URL is not in the sitemap). */
export async function loadYearHub(lang: Lang, s: YearScope, year: number): Promise<YearHubData | null> {
  const catalog = await getCatalog();
  const [items, years, ...others] = await Promise.all([
    yearHubItems(lang, s, year, catalog),
    hubYears(lang, s, catalog),
    ...LANGS.filter((l) => l !== lang).map(async (l) => ((await hubYears(l, s, catalog)).some((y) => y.year === year) ? l : null)),
  ]);
  if (items.length === 0) return null;
  const used = new Set(items.map((i) => i.subjectId));
  const subjects = catalog.subjects.filter((x) => used.has(x.id)).sort((a, b) => a.order - b.order);
  const langPaths: Partial<Record<Lang, string>> = { [lang]: yearHubPath(lang, s, year) };
  for (const l of others) if (l) langPaths[l] = yearHubPath(l, s, year);
  return { lang, scope: s, year, catalog, items, years, subjects, path: yearHubPath(lang, s, year), langPaths };
}

export function yearHubMetadata(d: YearHubData): Metadata {
  const { lang, scope: s, year } = d;
  const level = s.level;
  return pageMetadata({
    lang,
    title: yearHubTitle(lang, s, year, MEDIUM_LABEL[lang].en),
    description: yearHubDescription(lang, s, year, d.items, d.subjects.map((x) => x.names[lang])),
    path: d.path,
    langPaths: d.langPaths,
    keywords: metaKeywords(
      examYearKeywords({ level, lang, years: d.years.map((y) => y.year), grade: s.grade }).slice(0, 3),
      [`${year} ${s.level === "grade" ? `Grade ${s.grade}` : LEVEL_SHORT[level].en} ${d.subjects[0]?.names.en ?? ""} past paper`.replace(/\s+/g, " ")],
      pick(LEVEL_KEYWORDS[level], lang, 4),
    ),
    level,
  });
}

/**
 * docs/18 S6 "on publish": besides the paper itself, IndexNow hears about its subject page, its
 * year hub and the hub's parent list. Never throws — a failed lookup must not fail the admin action.
 */
export async function relatedHubPaths(ids: string[]): Promise<string[]> {
  const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
  if (valid.length === 0) return [];
  try {
    await connectDb();
    const [docs, catalog] = await Promise.all([
      Resource.find(
        { _id: trusted({ $in: valid }), status: "published" },
        { level: 1, year: 1, grade: 1, medium: 1, subjectId: 1, categoryId: 1, isPaid: 1 },
      ).lean(),
      getCatalog(),
    ]);
    const out = new Set<string>();
    for (const d of docs) {
      const subject = catalog.subjects.find((x) => x.id === String(d.subjectId));
      if (subject) out.add(subjectUrl(d.medium, subject, { grade: d.grade ?? undefined }));
      const scope: YearScope | null = d.level === "grade" ? (d.grade ? { level: "grade", grade: d.grade } : null) : { level: d.level as "al" | "ol" };
      if (!scope || d.isPaid || d.year == null) continue;
      if (!hubCategories(catalog, scope).some((c) => c.id === String(d.categoryId))) continue;
      out.add(yearHubPath(d.medium, scope, d.year));
      out.add(yearHubPath(d.medium, scope));
    }
    return [...out];
  } catch (err) {
    console.warn("relatedHubPaths failed", err instanceof Error ? err.message : err);
    return [];
  }
}
