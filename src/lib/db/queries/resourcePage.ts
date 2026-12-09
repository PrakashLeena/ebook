import "server-only";

import { Types } from "mongoose";
import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { Category, Resource } from "@/lib/db/models";
import { publicEnv } from "@/lib/env.public";
import { previewKey, publicObjectUrl } from "@/lib/r2/keys";
import { ELABORATIONS } from "@/shared/categories";
import { type L3, type Lang, LANGS, type Level, type Part, type ResourceFormat, type ResourceMime, type Term } from "@/shared/i18n/locales";

import { compareResources, directDownloadUrl, getSubjectResources, type ResourceItem } from "./resources";
import { RESOURCE_PAGE_REVALIDATE, resourcesTag, resourceSlugTag, resourceTag } from "./tags";

/** slug → which resource (and whether the slug is an old one). Includes drafts / archived. */
export type SlugHit = {
  id: string;
  slug: string; // the current slug
  isPrevious: boolean;
  status: "draft" | "published" | "archived";
  medium: Lang;
  isPaid: boolean;
  subjectId: string;
  /** In the Elaborations category: its public page is the teaser /[lang]/elaboration/[slug]. */
  elaboration: boolean;
};

async function loadSlugHit(slug: string): Promise<SlugHit | null> {
  await connectDb();
  const d = await Resource.findOne(
    { $or: [{ slug }, { previousSlugs: slug }] },
    { slug: 1, status: 1, medium: 1, isPaid: 1, subjectId: 1, categoryId: 1 },
  ).lean();
  if (!d) return null;
  const elab = await Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean();
  return {
    id: String(d._id),
    slug: d.slug,
    isPrevious: d.slug !== slug,
    status: d.status,
    medium: d.medium,
    isPaid: d.isPaid,
    subjectId: String(d.subjectId),
    elaboration: elab != null && String(elab._id) === String(d.categoryId),
  };
}

/**
 * Cached per slug; admin changes revalidate resourceSlugTag(old) + resourceSlugTag(new).
 * This cache survives deploys: after a bulk slug change made outside the app (scripts/migrate-slugs.ts)
 * bump the key version so old slugs stop resolving to their cached "current" hit.
 */
export const findResourceBySlug = cache((slug: string): Promise<SlugHit | null> =>
  unstable_cache(() => loadSlugHit(slug), ["resource-slug-v3", slug], {
    tags: [resourceSlugTag(slug)],
    revalidate: RESOURCE_PAGE_REVALIDATE,
  })(),
);

/** Everything a resource page shows — never r2Key / sha256 / bucket (only the public URL of free files). */
export type ResourceDetail = {
  id: string;
  slug: string;
  level: Level;
  subjectId: string;
  medium: Lang;
  categoryId: string;
  sourceId?: string;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  syllabus?: "old" | "new";
  title: L3;
  customTitle?: Partial<L3>;
  description?: Partial<L3>;
  isPaid: boolean;
  priceCents?: number;
  sizeBytes: number;
  pages?: number;
  mime: ResourceMime;
  format: ResourceFormat;
  durationSec?: number;
  questionCount?: number;
  relatedPaperIds?: string[];
  watermark: boolean;
  maxDownloads: number;
  thumbKey?: string;
  thumbWidth?: number;
  thumbHeight?: number;
  coverKey?: string;
  /** Free PDFs only: the public CDN URL of the (branded) file, for the pdf.js preview (docs/18 S3). */
  previewUrl?: string;
  /** docs/19 T5: direct CDN download (file stored as an attachment), else use /api/download/:id. */
  directUrl?: string;
  /** docs/19 T5: page images (1000px + 480px WebP) — shown instead of pdf.js when present. */
  previews?: { pages: { src: string; src480: string; height: number }[] };
  publishedAt?: string;
  updatedAt?: string;
};

type Loose = { ta?: string | null; en?: string | null; si?: string | null } | null | undefined;
const partial = (v: Loose): Partial<L3> | undefined =>
  v && (v.ta || v.en || v.si) ? { ta: v.ta ?? undefined, en: v.en ?? undefined, si: v.si ?? undefined } : undefined;

/** Public CDN URL of a free, public PDF (it is what /api/download redirects to anyway). */
function previewUrlOf(d: { isPaid: boolean; bucket: string; r2Key: string; mime: string }): string | undefined {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (!base || d.isPaid || d.bucket !== "public" || d.mime !== "application/pdf") return undefined;
  return publicObjectUrl(base, d.r2Key);
}

/** Page-image URLs of a free PDF (rendered by pdf:compress), if complete. */
function previewsOf(d: { isPaid: boolean; previewPrefix?: string | null; previewPages?: number | null; previewHeights?: number[] | null }): ResourceDetail["previews"] {
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  const n = d.previewPages ?? 0;
  if (!base || d.isPaid || !d.previewPrefix || n < 1 || (d.previewHeights?.length ?? 0) < n) return undefined;
  return {
    pages: Array.from({ length: n }, (_, i) => ({
      src: publicObjectUrl(base, previewKey(d.previewPrefix!, i + 1, 1000)),
      src480: publicObjectUrl(base, previewKey(d.previewPrefix!, i + 1, 480)),
      height: d.previewHeights![i]!,
    })),
  };
}

async function loadDetail(id: string): Promise<ResourceDetail | null> {
  await connectDb();
  const d = await Resource.findOne(
    { _id: new Types.ObjectId(id), status: "published" },
    {
      slug: 1, level: 1, subjectId: 1, medium: 1, categoryId: 1, sourceId: 1, year: 1, grade: 1, term: 1, part: 1,
      syllabus: 1, title: 1, customTitle: 1, description: 1, isPaid: 1, priceCents: 1, sizeBytes: 1, pages: 1, mime: 1,
      watermark: 1, maxDownloadsPerPurchase: 1, thumbKey: 1, thumbWidth: 1, thumbHeight: 1, coverKey: 1,
      publishedAt: 1, updatedAt: 1, format: 1, durationSec: 1, questionCount: 1, relatedPaperIds: 1, bucket: 1, r2Key: 1,
      compressStatus: 1, previewPrefix: 1, previewPages: 1, previewHeights: 1,
    },
  ).lean();
  if (!d) return null;
  return {
    id: String(d._id),
    slug: d.slug,
    level: d.level,
    subjectId: String(d.subjectId),
    medium: d.medium,
    categoryId: String(d.categoryId),
    sourceId: d.sourceId ? String(d.sourceId) : undefined,
    year: d.year ?? undefined,
    grade: d.grade ?? undefined,
    term: (d.term ?? undefined) as Term | undefined,
    part: d.part,
    syllabus: d.syllabus ?? undefined,
    title: { ta: d.title.ta ?? "", en: d.title.en ?? "", si: d.title.si ?? "" },
    customTitle: partial(d.customTitle),
    description: partial(d.description),
    isPaid: d.isPaid,
    priceCents: d.priceCents ?? undefined,
    sizeBytes: d.sizeBytes,
    pages: d.pages ?? undefined,
    mime: d.mime,
    format: d.format ?? "pdf",
    durationSec: d.durationSec ?? undefined,
    questionCount: d.questionCount ?? undefined,
    relatedPaperIds: d.relatedPaperIds?.length ? d.relatedPaperIds.map(String) : undefined,
    watermark: d.watermark,
    maxDownloads: d.maxDownloadsPerPurchase,
    thumbKey: d.thumbKey ?? undefined,
    thumbWidth: d.thumbWidth ?? undefined,
    thumbHeight: d.thumbHeight ?? undefined,
    coverKey: d.coverKey ?? undefined,
    previewUrl: previewUrlOf(d),
    directUrl: directDownloadUrl(d),
    previews: previewsOf(d),
    publishedAt: d.publishedAt ? d.publishedAt.toISOString() : undefined,
    updatedAt: (d as { updatedAt?: Date }).updatedAt?.toISOString(),
  };
}

/** Published resource for its page, cached with resource:<id> + resources:<subjectId>. */
export const getResourceDetail = cache((id: string, subjectId: string): Promise<ResourceDetail | null> =>
  unstable_cache(() => loadDetail(id), ["resource-detail-v5", id], {
    tags: [resourceTag(id), resourcesTag(subjectId)],
    revalidate: RESOURCE_PAGE_REVALIDATE,
  })(),
);

/** The same paper's identity, ignoring the part (siblings share it). */
const samePaper = (a: Pick<ResourceDetail, "categoryId" | "year" | "grade" | "term" | "sourceId">, b: ResourceItem) =>
  a.categoryId === b.categoryId &&
  (a.year ?? null) === (b.year ?? null) &&
  (a.grade ?? null) === (b.grade ?? null) &&
  (a.term ?? null) === (b.term ?? null) &&
  (a.sourceId ?? null) === (b.sourceId ?? null);

export type RelatedResources = {
  /** Other parts of this paper (Part I · Part II · Marking Scheme), same medium. */
  siblings: ResourceItem[];
  /** The exact same resource in the other mediums that have it (= hreflang alternates). */
  otherMediums: { medium: Lang; item: ResourceItem }[];
  /** Same subject / category / medium (and grade), ±4 years: one resource per year. */
  nearbyYears: ResourceItem[];
};

/** Pure: compute related resources from per-medium subject lists (unit-tested). */
export function relatedFrom(r: ResourceDetail, byMedium: Partial<Record<Lang, ResourceItem[]>>): RelatedResources {
  const own = byMedium[r.medium] ?? [];
  const siblings = own.filter((i) => i.id !== r.id && samePaper(r, i)).sort(compareResources);

  const otherMediums: RelatedResources["otherMediums"] = [];
  for (const medium of LANGS) {
    if (medium === r.medium) continue;
    const match = (byMedium[medium] ?? []).find((i) => samePaper(r, i) && i.part === r.part);
    if (match) otherMediums.push({ medium, item: match });
  }

  const nearbyYears: ResourceItem[] = [];
  if (r.year != null) {
    const byYear = new Map<number, ResourceItem>();
    for (const i of own) {
      if (i.year == null || i.year === r.year || Math.abs(i.year - r.year) > 4) continue;
      if (i.categoryId !== r.categoryId || (i.grade ?? null) !== (r.grade ?? null)) continue;
      const current = byYear.get(i.year);
      // Prefer the same part, then the same source, then the first in list order.
      const score = (x: ResourceItem) => (x.part === r.part ? 2 : 0) + ((x.sourceId ?? null) === (r.sourceId ?? null) ? 1 : 0);
      if (!current || score(i) > score(current)) byYear.set(i.year, i);
    }
    nearbyYears.push(...[...byYear.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)));
  }
  return { siblings, otherMediums, nearbyYears };
}

export async function getRelatedResources(r: ResourceDetail): Promise<RelatedResources> {
  const lists = await Promise.all(LANGS.map(async (m) => [m, await getSubjectResources(r.subjectId, m)] as const));
  return relatedFrom(r, Object.fromEntries(lists));
}
