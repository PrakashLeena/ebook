import "server-only";

import { Types } from "mongoose";
import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { LANGS, type L3, type Lang, type Level, type Part, type Term } from "@/lib/i18n/locales";
import { isBuildPhase } from "@/lib/runtime";

import { PUBLIC_REVALIDATE, RESOURCE_STATS_TAG, resourcesTag } from "./tags";

/** What a public list row needs — never r2Key / sha256 / internal fields. */
export type ResourceItem = {
  id: string;
  slug: string;
  categoryId: string;
  sourceId?: string;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  title: L3;
  customTitle?: Partial<L3>;
  isPaid: boolean;
  priceCents?: number;
  sizeBytes: number;
  pages?: number;
  coverKey?: string;
  mime: "application/pdf" | "application/zip";
};

const PART_ORDER: Record<Part, number> = {
  "part-1": 0,
  "part-2": 1,
  "part-3": 2,
  full: 3,
  "marking-scheme": 4,
  answers: 5,
};

/** Year desc, then Part I, II, III, full, Marking Scheme, Answers. */
export const compareResources = (a: ResourceItem, b: ResourceItem) =>
  (b.year ?? 0) - (a.year ?? 0) || (a.term ?? 0) - (b.term ?? 0) || PART_ORDER[a.part] - PART_ORDER[b.part];

async function loadSubjectResources(subjectId: string, medium: Lang): Promise<ResourceItem[]> {
  await connectDb();
  const docs = await Resource.find(
    { subjectId: new Types.ObjectId(subjectId), medium, status: "published" },
    {
      slug: 1,
      categoryId: 1,
      sourceId: 1,
      year: 1,
      grade: 1,
      term: 1,
      part: 1,
      title: 1,
      customTitle: 1,
      isPaid: 1,
      priceCents: 1,
      sizeBytes: 1,
      pages: 1,
      coverKey: 1,
      mime: 1,
    },
  ).lean();

  const items: ResourceItem[] = docs.map((d) => ({
    id: String(d._id),
    slug: d.slug,
    categoryId: String(d.categoryId),
    sourceId: d.sourceId ? String(d.sourceId) : undefined,
    year: d.year ?? undefined,
    grade: d.grade ?? undefined,
    term: (d.term ?? undefined) as Term | undefined,
    part: d.part,
    title: { ta: d.title.ta ?? "", en: d.title.en ?? "", si: d.title.si ?? "" }, // all required by schema
    customTitle: d.customTitle
      ? { ta: d.customTitle.ta ?? undefined, en: d.customTitle.en ?? undefined, si: d.customTitle.si ?? undefined }
      : undefined,
    isPaid: d.isPaid,
    priceCents: d.priceCents ?? undefined,
    sizeBytes: d.sizeBytes,
    pages: d.pages ?? undefined,
    coverKey: d.coverKey ?? undefined,
    mime: d.mime,
  }));
  return items.sort(compareResources);
}

/** All published resources of one subject in one medium (lists are small), cached per subject. */
export const getSubjectResources = cache((subjectId: string, medium: Lang): Promise<ResourceItem[]> => {
  if (!Types.ObjectId.isValid(subjectId) || !LANGS.includes(medium)) return Promise.resolve([]);
  return unstable_cache(() => loadSubjectResources(subjectId, medium), ["subject-resources-v2", subjectId, medium], {
    tags: [resourcesTag(subjectId)],
    revalidate: PUBLIC_REVALIDATE,
  })();
});

/** One aggregated row per subject × category × year × grade × paid flag. */
export type ResourceStatRow = {
  subjectId: string;
  categoryId: string;
  year?: number;
  grade?: number;
  isPaid: boolean;
  files: number;
  bytes: number;
};

async function loadResourceStats(level: Level, medium: Lang): Promise<ResourceStatRow[]> {
  await connectDb();
  const rows = await Resource.aggregate<{
    _id: { subjectId: Types.ObjectId; categoryId: Types.ObjectId; year?: number; grade?: number; isPaid: boolean };
    files: number;
    bytes: number;
  }>([
    { $match: { level, medium, status: "published" } },
    {
      $group: {
        _id: { subjectId: "$subjectId", categoryId: "$categoryId", year: "$year", grade: "$grade", isPaid: "$isPaid" },
        files: { $sum: 1 },
        bytes: { $sum: "$sizeBytes" },
      },
    },
  ]);
  return rows.map((r) => ({
    subjectId: String(r._id.subjectId),
    categoryId: String(r._id.categoryId),
    year: r._id.year ?? undefined,
    grade: r._id.grade ?? undefined,
    isPaid: r._id.isPaid,
    files: r.files,
    bytes: r.bytes,
  }));
}

/** Counts for subject rows and the package-builder summary, cached per level + medium. */
export const getResourceStats = cache(async (level: Level, medium: Lang): Promise<ResourceStatRow[]> => {
  try {
    return await unstable_cache(() => loadResourceStats(level, medium), ["resource-stats-v1", level, medium], {
      tags: [RESOURCE_STATS_TAG],
      revalidate: PUBLIC_REVALIDATE,
    })();
  } catch (err) {
    if (!isBuildPhase()) throw err;
    return []; // build without MongoDB: counts fill in on the first ISR revalidation
  }
});

/** subjectId → number of published resources (optionally for one grade). */
export function countsBySubject(rows: ResourceStatRow[], grade?: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (grade != null && r.grade !== grade) continue;
    out.set(r.subjectId, (out.get(r.subjectId) ?? 0) + r.files);
  }
  return out;
}
