import "server-only";

import { Types } from "mongoose";
import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env.public";
import { publicObjectUrl } from "@/lib/r2/keys";
import { LANGS, type L3, type Lang, type Level, type Part, type ResourceFormat, type ResourceMime, type Term } from "@/shared/i18n/locales";
import { isBuildPhase } from "@/lib/runtime";
import { NON_PAPER_PARTS } from "@/shared/papers";

import { PUBLIC_REVALIDATE, RESOURCE_STATS_TAG, resourcesTag, SITEMAP_TAG } from "./tags";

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
  mime: ResourceMime;
  /** Elaborations (docs/13 B2): how it opens, length and the paper(s) it explains. */
  format: ResourceFormat;
  durationSec?: number;
  questionCount?: number;
  relatedPaperIds?: string[];
  /**
   * docs/19 T5: free PDFs stored with `Content-Disposition: attachment` (set by pdf:compress) download
   * straight from the CDN — no /api/download hop. Absent → the button uses /api/download/:id.
   */
  directUrl?: string;
  /** docs/18 S6 freshness: ISO times for the "New" badge, JSON-LD and sitemap lastmod. */
  publishedAt?: string;
  updatedAt?: string;
};

/** CDN URL for a direct download, only once pdf:compress has stored the file as an attachment. */
export function directDownloadUrl(d: { isPaid: boolean; bucket?: string | null; r2Key?: string | null; compressStatus?: string | null }): string | undefined {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (!base || d.isPaid || d.bucket !== "public" || !d.r2Key) return undefined;
  if (d.compressStatus !== "compressed" && d.compressStatus !== "skipped-small-gain") return undefined;
  return publicObjectUrl(base, d.r2Key);
}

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

/** Fields a public list row needs (never r2Key / sha256 / internal fields). */
const ITEM_PROJECTION = {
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
      format: 1,
      durationSec: 1,
      questionCount: 1,
      relatedPaperIds: 1,
      publishedAt: 1,
      updatedAt: 1,
    } as const;

type ItemDoc = Awaited<ReturnType<typeof findItems>>[number];
type ItemFilter = { medium: Lang; status: "published" } & ({ subjectId: Types.ObjectId } | { categoryId: Types.ObjectId });
const findItems = (filter: ItemFilter) =>
  // bucket / r2Key / compressStatus only feed directUrl — never copied into the item.
  Resource.find(filter, { ...ITEM_PROJECTION, subjectId: 1, level: 1, bucket: 1, r2Key: 1, compressStatus: 1 }).lean();
const toItem = (d: ItemDoc): ResourceItem => ({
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
    format: d.format ?? "pdf",
    durationSec: d.durationSec ?? undefined,
    questionCount: d.questionCount ?? undefined,
    relatedPaperIds: d.relatedPaperIds?.length ? d.relatedPaperIds.map(String) : undefined,
    directUrl: directDownloadUrl(d),
    publishedAt: d.publishedAt ? d.publishedAt.toISOString() : undefined,
    updatedAt: (d as { updatedAt?: Date }).updatedAt?.toISOString(),
  });

async function loadSubjectResources(subjectId: string, medium: Lang): Promise<ResourceItem[]> {
  await connectDb();
  const docs = await findItems({ subjectId: new Types.ObjectId(subjectId), medium, status: "published" });
  return docs.map(toItem).sort(compareResources);
}

/** A hub row (docs/16 N2): a list item plus where it belongs. */
export type HubItem = ResourceItem & { subjectId: string; level: Level };

async function loadCategoryResources(categoryId: string, medium: Lang): Promise<HubItem[]> {
  await connectDb();
  const docs = await findItems({ categoryId: new Types.ObjectId(categoryId), medium, status: "published" });
  return docs.map((d) => ({ ...toItem(d), subjectId: String(d.subjectId), level: d.level as Level })).sort(compareResources);
}

/** Every published item of one category in one medium (the Elaborations hub), cached like subject lists. */
export const getCategoryResources = cache((categoryId: string, medium: Lang): Promise<HubItem[]> => {
  if (!Types.ObjectId.isValid(categoryId) || !LANGS.includes(medium)) return Promise.resolve([]);
  return unstable_cache(() => loadCategoryResources(categoryId, medium), ["category-resources-v4", categoryId, medium], {
    tags: [SITEMAP_TAG],
    revalidate: PUBLIC_REVALIDATE,
  })();
});

/** All published resources of one subject in one medium (lists are small), cached per subject. */
export const getSubjectResources = cache((subjectId: string, medium: Lang): Promise<ResourceItem[]> => {
  if (!Types.ObjectId.isValid(subjectId) || !LANGS.includes(medium)) return Promise.resolve([]);
  return unstable_cache(() => loadSubjectResources(subjectId, medium), ["subject-resources-v6", subjectId, medium], {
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
  /** Every published file (papers, marking schemes, answers): the ZIP builder's count. */
  files: number;
  /** Question papers only (no marking schemes / answers): what "{n} papers" shows (docs/20 U1). */
  papers: number;
  bytes: number;
};

export type PastPaperHubSubject = {
  subjectId: string;
  years: { year: number; slug: string }[];
};

async function loadPastPaperHubSubjects(level: Level, medium: Lang, categoryId: string): Promise<PastPaperHubSubject[]> {
  if (!Types.ObjectId.isValid(categoryId)) return [];
  await connectDb();
  const rows = await Resource.aggregate<{
    _id: Types.ObjectId;
    years: { year: number; slug: string }[];
  }>([
    {
      $match: {
        level,
        medium,
        categoryId: new Types.ObjectId(categoryId),
        status: "published",
        isPaid: false,
        year: { $exists: true, $ne: null },
      },
    },
    { $sort: { subjectId: 1, year: -1, part: 1, slug: 1 } },
    { $group: { _id: { subjectId: "$subjectId", year: "$year" }, slug: { $first: "$slug" } } },
    { $sort: { "_id.subjectId": 1, "_id.year": -1 } },
    { $group: { _id: "$_id.subjectId", years: { $push: { year: "$_id.year", slug: "$slug" } } } },
    { $project: { years: { $slice: ["$years", 3] } } },
  ]);
  return rows.map((row) => ({ subjectId: String(row._id), years: row.years }));
}

/** Latest three free paper years per subject, for the SEO hub pages. */
export const getPastPaperHubSubjects = cache(
  (level: Level, medium: Lang, categoryId: string): Promise<PastPaperHubSubject[]> =>
    unstable_cache(() => loadPastPaperHubSubjects(level, medium, categoryId), ["past-paper-hub-v1", level, medium, categoryId], {
      tags: [RESOURCE_STATS_TAG],
      revalidate: PUBLIC_REVALIDATE,
    })(),
);

async function loadResourceStats(level: Level, medium: Lang): Promise<ResourceStatRow[]> {
  await connectDb();
  const rows = await Resource.aggregate<{
    _id: { subjectId: Types.ObjectId; categoryId: Types.ObjectId; year?: number; grade?: number; isPaid: boolean };
    files: number;
    papers: number;
    bytes: number;
  }>([
    { $match: { level, medium, status: "published" } },
    {
      $group: {
        _id: { subjectId: "$subjectId", categoryId: "$categoryId", year: "$year", grade: "$grade", isPaid: "$isPaid" },
        files: { $sum: 1 },
        papers: { $sum: { $cond: [{ $in: ["$part", trusted([...NON_PAPER_PARTS])] }, 0, 1] } },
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
    papers: r.papers,
    bytes: r.bytes,
  }));
}

/** Counts for subject rows and the package-builder summary, cached per level + medium. */
export const getResourceStats = cache(async (level: Level, medium: Lang): Promise<ResourceStatRow[]> => {
  try {
    return await unstable_cache(() => loadResourceStats(level, medium), ["resource-stats-v2", level, medium], {
      tags: [RESOURCE_STATS_TAG],
      revalidate: PUBLIC_REVALIDATE,
    })();
  } catch (err) {
    if (!isBuildPhase()) throw err;
    return []; // build without MongoDB: counts fill in on the first ISR revalidation
  }
});

/** subjectId → number of published question papers, marking schemes and answers excluded (optionally for one grade). */
export function countsBySubject(rows: ResourceStatRow[], grade?: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (grade != null && r.grade !== grade) continue;
    out.set(r.subjectId, (out.get(r.subjectId) ?? 0) + r.papers);
  }
  return out;
}

/** Subject → earliest/latest published year, for compact subject-card facts. */
export function yearRangeBySubject(rows: ResourceStatRow[], grade?: number): Map<string, { first: number; last: number }> {
  const out = new Map<string, { first: number; last: number }>();
  for (const row of rows) {
    if (row.year == null || row.papers <= 0 || (grade != null && row.grade !== grade)) continue; // range = question papers
    const range = out.get(row.subjectId);
    if (!range) out.set(row.subjectId, { first: row.year, last: row.year });
    else {
      range.first = Math.min(range.first, row.year);
      range.last = Math.max(range.last, row.year);
    }
  }
  return out;
}
