import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { Category, PackagePreset, Source, Subject } from "@/lib/db/models";
import * as dict from "@/shared/i18n/dictionary";
import { type Grade, type L3, type Lang, LANGS, type Level, type SourceType, type Stream, type SubjectGroup } from "@/shared/i18n/locales";
import { isBuildPhase, warnOnce } from "@/lib/runtime";

import { CATALOG_TAG, PUBLIC_REVALIDATE } from "./tags";

/** Plain, JSON-serialisable catalog records (ids as strings). */
export type CatalogSubject = {
  id: string;
  slug: string;
  level: Level;
  names: L3;
  shortNames?: L3;
  streams: Stream[];
  primaryStream?: Stream;
  grades: Grade[];
  mediums: Lang[];
  group?: SubjectGroup;
  icon?: string;
  order: number;
};

export type CatalogCategory = {
  id: string;
  slug: string;
  names: L3;
  singular: L3;
  levels: Level[];
  streams: Stream[];
  subjectIds: string[];
  isDefault: boolean;
  supportsYearRange: boolean;
  order: number;
};

export type CatalogSource = {
  id: string;
  slug: string;
  type: SourceType;
  names: L3;
  shortNames?: L3;
  showAsGradeChip: boolean;
  order: number;
};

export type CatalogPreset = {
  id: string;
  slug: string;
  names: L3;
  level: Level;
  stream?: Stream;
  subjectIds: string[];
  order: number;
};

export type Catalog = {
  subjects: CatalogSubject[];
  categories: CatalogCategory[];
  sources: CatalogSource[];
  presets: CatalogPreset[];
};

type LooseL3 = { ta?: string | null; en?: string | null; si?: string | null };

/** Mongoose infers L3 sub-fields as optional; the schema requires all three. */
const pickL3 = (v: LooseL3 | null | undefined): L3 | undefined =>
  v ? { ta: v.ta ?? "", en: v.en ?? "", si: v.si ?? "" } : undefined;

async function loadCatalog(): Promise<Catalog> {
  await connectDb();
  const [subjects, categories, sources, presets] = await Promise.all([
    Subject.find({ active: true }).sort({ order: 1 }).lean(),
    Category.find({ active: true }).sort({ order: 1 }).lean(),
    Source.find({ active: true }).sort({ order: 1 }).lean(),
    PackagePreset.find({ active: true }).sort({ order: 1 }).lean(),
  ]);

  return {
    subjects: subjects.map((s) => ({
      id: String(s._id),
      slug: s.slug,
      level: s.level,
      names: pickL3(s.names)!,
      shortNames: pickL3(s.shortNames),
      streams: s.streams,
      primaryStream: s.primaryStream ?? undefined,
      grades: s.grades as Grade[],
      mediums: s.mediums,
      group: s.group ?? undefined,
      icon: s.icon ?? undefined,
      order: s.order,
    })),
    categories: categories.map((c) => ({
      id: String(c._id),
      slug: c.slug,
      names: pickL3(c.names)!,
      singular: pickL3(c.singular)!,
      levels: c.levels,
      streams: c.streams,
      subjectIds: c.subjectIds.map(String),
      isDefault: c.isDefault,
      supportsYearRange: c.supportsYearRange,
      order: c.order,
    })),
    sources: sources.map((s) => ({
      id: String(s._id),
      slug: s.slug,
      type: s.type,
      names: pickL3(s.names)!,
      shortNames: pickL3(s.shortNames),
      showAsGradeChip: s.showAsGradeChip,
      order: s.order,
    })),
    presets: presets.map((p) => ({
      id: String(p._id),
      slug: p.slug,
      names: pickL3(p.names)!,
      level: p.level,
      stream: p.stream ?? undefined,
      subjectIds: p.subjectIds.map(String),
      order: p.order,
    })),
  };
}

const cachedCatalog = unstable_cache(loadCatalog, ["catalog-v1"], {
  tags: [CATALOG_TAG],
  revalidate: PUBLIC_REVALIDATE,
});

/** Whole active catalog from the DB; throws if the DB is unreachable. Use for generateStaticParams. */
export const getCatalogStrict = cache(() => cachedCatalog());

/**
 * Whole active catalog (~150 small docs), cached and deduped per request.
 * During `next build` only, a missing/unreachable DB falls back to the code dictionary so the
 * build never requires MongoDB; at runtime errors propagate (ISR keeps the last good page).
 */
export const getCatalog = cache(async (): Promise<Catalog> => {
  try {
    return await cachedCatalog();
  } catch (err) {
    if (!isBuildPhase()) throw err;
    warnOnce("catalog-fallback", `Build without MongoDB (${err instanceof Error ? err.message : err}) — using the code dictionary.`);
    return dictionaryCatalog();
  }
});

/**
 * For generateStaticParams of DB-driven pages: the real catalog, or null when the DB is not
 * reachable (then the pages are not pre-rendered and render on demand with ISR instead).
 */
export async function catalogForStaticParams(): Promise<Catalog | null> {
  try {
    return await getCatalogStrict();
  } catch (err) {
    warnOnce("static-params", `Skipping DB-driven static params (${err instanceof Error ? err.message : err}).`);
    return null;
  }
}

/** Catalog built from src/lib/i18n/dictionary.ts (build-time fallback). Ids are synthetic. */
export function dictionaryCatalog(): Catalog {
  const subjectId = (level: string, slug: string) => `dict:${level}:${slug}`;
  return {
    subjects: dict.SUBJECTS.map((s, order) => ({
      id: subjectId(s.level, s.slug),
      slug: s.slug,
      level: s.level,
      names: s.names,
      shortNames: s.shortNames,
      streams: s.streams ?? [],
      primaryStream: s.primaryStream ?? s.streams?.[0],
      grades: s.grades ?? [],
      mediums: s.mediums ?? [...LANGS],
      group: s.group,
      order,
    })),
    categories: dict.CATEGORIES.map((c, order) => ({
      id: `dict:category:${c.slug}`,
      slug: c.slug,
      names: c.names,
      singular: c.singular,
      levels: c.levels,
      streams: [],
      subjectIds: [],
      isDefault: c.isDefault ?? false,
      supportsYearRange: c.supportsYearRange ?? false,
      order,
    })),
    sources: dict.SOURCES.map((s, order) => ({
      id: `dict:source:${s.slug}`,
      slug: s.slug,
      type: s.type,
      names: s.names,
      shortNames: s.shortNames,
      showAsGradeChip: s.showAsGradeChip ?? false,
      order,
    })),
    presets: dict.PRESETS.map((p, order) => ({
      id: `dict:preset:${p.slug}`,
      slug: p.slug,
      names: p.names,
      level: p.level,
      stream: p.stream,
      subjectIds: p.subjectSlugs.map((slug) => subjectId(p.level, slug)),
      order,
    })),
  };
}

// ── Pure selectors over a Catalog ──────────────────────────────────────────────────────────

export const inMedium = (s: CatalogSubject, lang: Lang) => s.mediums.includes(lang);

/** A/L subjects of a stream; the stream's own subjects first, shared ones (ICT, Agri…) after. */
export function streamSubjects(catalog: Catalog, stream: Stream, lang: Lang): CatalogSubject[] {
  const list = catalog.subjects.filter((s) => s.level === "al" && s.streams.includes(stream) && inMedium(s, lang));
  const own = (s: CatalogSubject) => (s.primaryStream ?? s.streams[0]) === stream;
  return [...list.filter(own), ...list.filter((s) => !own(s))];
}

export function olSubjects(catalog: Catalog, lang: Lang): CatalogSubject[] {
  return catalog.subjects.filter((s) => s.level === "ol" && inMedium(s, lang));
}

export function gradeSubjects(catalog: Catalog, grade: Grade, lang: Lang): CatalogSubject[] {
  return catalog.subjects.filter((s) => s.level === "grade" && s.grades.includes(grade) && inMedium(s, lang));
}

export function findCatalogSubject(catalog: Catalog, level: Level, slug: string): CatalogSubject | undefined {
  return catalog.subjects.find((s) => s.level === level && s.slug === slug);
}

/** Categories that may appear as tabs for this subject (level, stream and subject restrictions). */
export function categoriesFor(catalog: Catalog, subject: CatalogSubject, stream?: Stream): CatalogCategory[] {
  return catalog.categories.filter(
    (c) =>
      c.levels.includes(subject.level) &&
      (c.streams.length === 0 || (stream != null && c.streams.includes(stream))) &&
      (c.subjectIds.length === 0 || c.subjectIds.includes(subject.id)),
  );
}

/** The always-shown default tab for a level (past-papers for A/L + O/L, term-papers for grades). */
export function defaultCategoryFor(categories: CatalogCategory[], level: Level): CatalogCategory | undefined {
  const preferred = level === "grade" ? "term-papers" : "past-papers";
  return categories.find((c) => c.slug === preferred) ?? categories.find((c) => c.isDefault);
}

export const presetsFor = (catalog: Catalog, level: Level, stream?: Stream) =>
  catalog.presets.filter((p) => p.level === level && (level !== "al" || p.stream === stream));

export const sourceMap = (catalog: Catalog) => new Map(catalog.sources.map((s) => [s.id, s]));
export const categoryMap = (catalog: Catalog) => new Map(catalog.categories.map((c) => [c.id, c]));
