import "server-only";

import { connectDb } from "@/lib/db/connect";
import { Category, PackagePreset, Source, Subject } from "@/lib/db/models";
import type { L3, Lang, Level, SourceType, Stream } from "@/shared/i18n/locales";

type Names = { ta?: string | null; en?: string | null; si?: string | null } | null | undefined;
const l3 = (v: Names): L3 => ({ ta: v?.ta ?? "", en: v?.en ?? "", si: v?.si ?? "" });
const opt = (v: Names): L3 | undefined => (v && (v.en || v.si || v.ta) ? l3(v) : undefined);

/** Every subject/category/source/preset (active or not) as plain objects for admin forms. */
export type AdminSubject = {
  id: string;
  slug: string;
  level: Level;
  names: L3;
  shortNames?: L3;
  streams: Stream[];
  primaryStream?: Stream;
  grades: number[];
  mediums: Lang[];
  group?: "core" | "basket";
  order: number;
  active: boolean;
};
export type AdminCategory = {
  id: string;
  slug: string;
  names: L3;
  singular: L3;
  levels: Level[];
  streams: Stream[];
  subjectIds: string[];
  isDefault: boolean;
  supportsYearRange: boolean;
  defaultPaid: boolean;
  defaultPriceCents?: number;
  order: number;
  active: boolean;
};
export type AdminSource = {
  id: string;
  slug: string;
  type: SourceType;
  names: L3;
  shortNames?: L3;
  showAsGradeChip: boolean;
  order: number;
  active: boolean;
};
export type AdminPreset = {
  id: string;
  slug: string;
  names: L3;
  level: Level;
  stream?: Stream;
  subjectIds: string[];
  order: number;
  active: boolean;
};
export type AdminCatalog = { subjects: AdminSubject[]; categories: AdminCategory[]; sources: AdminSource[]; presets: AdminPreset[] };

export async function loadAdminCatalog(): Promise<AdminCatalog> {
  await connectDb();
  const [subjects, categories, sources, presets] = await Promise.all([
    Subject.find({}).sort({ level: 1, order: 1 }).lean(),
    Category.find({}).sort({ order: 1 }).lean(),
    Source.find({}).sort({ type: 1, order: 1 }).lean(),
    PackagePreset.find({}).sort({ level: 1, order: 1 }).lean(),
  ]);
  return {
    subjects: subjects.map((s) => ({
      id: String(s._id),
      slug: s.slug,
      level: s.level,
      names: l3(s.names),
      shortNames: opt(s.shortNames),
      streams: s.streams,
      primaryStream: s.primaryStream ?? undefined,
      grades: s.grades,
      mediums: s.mediums,
      group: s.group ?? undefined,
      order: s.order,
      active: s.active,
    })),
    categories: categories.map((c) => ({
      id: String(c._id),
      slug: c.slug,
      names: l3(c.names),
      singular: l3(c.singular),
      levels: c.levels,
      streams: c.streams,
      subjectIds: c.subjectIds.map(String),
      isDefault: c.isDefault,
      supportsYearRange: c.supportsYearRange,
      defaultPaid: c.defaultPaid,
      defaultPriceCents: c.defaultPriceCents ?? undefined,
      order: c.order,
      active: c.active,
    })),
    sources: sources.map((s) => ({
      id: String(s._id),
      slug: s.slug,
      type: s.type,
      names: l3(s.names),
      shortNames: opt(s.shortNames),
      showAsGradeChip: s.showAsGradeChip,
      order: s.order,
      active: s.active,
    })),
    presets: presets.map((p) => ({
      id: String(p._id),
      slug: p.slug,
      names: l3(p.names),
      level: p.level,
      stream: p.stream ?? undefined,
      subjectIds: p.subjectIds.map(String),
      order: p.order,
      active: p.active,
    })),
  };
}

/** ?page= → 1-based page number (bounded). */
export const pageParam = (value: unknown, max = 10_000) => {
  const n = Number(typeof value === "string" ? value : 1);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : 1;
};

export const PAGE_SIZE = 50;

/**
 * skip/limit of an admin list. `?more=1` (phones' "Load more", docs/15 P2) returns pages 1…page
 * in one go, capped at 20 pages; otherwise just `page`.
 */
export function listWindow(query: Record<string, unknown>): { page: number; more: boolean; skip: number; limit: number } {
  const more = query.more === "1";
  const page = pageParam(query.page, more ? 20 : 10_000);
  return more ? { page, more, skip: 0, limit: page * PAGE_SIZE } : { page, more, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE };
}

/** A Date `days` days before now (kept out of render bodies). */
export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/** First instant of the current month (local server time). */
export const startOfMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};
