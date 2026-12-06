import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { Category, Resource, Subject } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ELABORATIONS } from "@/shared/categories";
import type { L3, Lang, Level } from "@/shared/i18n/locales";
import { isBuildPhase } from "@/lib/runtime";

import { PUBLIC_REVALIDATE, RESOURCE_STATS_TAG } from "./tags";

/** A paid, published item in the store (one medium). */
export type StoreItem = {
  id: string;
  slug: string;
  level: Level;
  subjectId: string;
  subjectName: L3;
  title: L3;
  description?: Partial<L3>;
  priceCents: number;
  pages?: number;
  sizeBytes: number;
  coverKey?: string;
  year?: number;
  maxDownloads: number;
};

type Names = { ta?: string | null; en?: string | null; si?: string | null } | null | undefined;
const l3 = (v: Names): L3 => ({ ta: v?.ta ?? "", en: v?.en ?? "", si: v?.si ?? "" });

async function loadStore(medium: Lang): Promise<StoreItem[]> {
  await connectDb();
  // Elaborations are sold from their own section (sign-in + teaser), never in the books store (docs/14 R1).
  const elab = await Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean();
  const docs = await Resource.find(
    { medium, status: "published", isPaid: true, ...(elab ? { categoryId: trusted({ $ne: elab._id }) } : {}) },
    { slug: 1, level: 1, subjectId: 1, title: 1, customTitle: 1, description: 1, priceCents: 1, pages: 1, sizeBytes: 1, coverKey: 1, year: 1, maxDownloadsPerPurchase: 1 },
  )
    .sort({ publishedAt: -1 })
    .lean();
  const subjects = await Subject.find({}, { names: 1 }).lean();
  const names = new Map(subjects.map((s) => [String(s._id), l3(s.names)]));
  return docs
    .filter((d) => d.priceCents)
    .map((d) => ({
      id: String(d._id),
      slug: d.slug,
      level: d.level,
      subjectId: String(d.subjectId),
      subjectName: names.get(String(d.subjectId)) ?? l3(null),
      title: d.customTitle?.en ? { ...l3(d.title), ...l3(d.customTitle) } : l3(d.title),
      description: d.description ? { ta: d.description.ta ?? undefined, en: d.description.en ?? undefined, si: d.description.si ?? undefined } : undefined,
      priceCents: d.priceCents!,
      pages: d.pages ?? undefined,
      sizeBytes: d.sizeBytes,
      coverKey: d.coverKey ?? undefined,
      year: d.year ?? undefined,
      maxDownloads: d.maxDownloadsPerPurchase,
    }));
}

/** All store items for one medium; refreshed whenever an admin publishes / prices / toggles. */
export const getStore = cache(async (medium: Lang): Promise<StoreItem[]> => {
  try {
    return await unstable_cache(() => loadStore(medium), ["store-v2", medium], { tags: [RESOURCE_STATS_TAG], revalidate: PUBLIC_REVALIDATE })();
  } catch (err) {
    if (!isBuildPhase()) throw err;
    return [];
  }
});

export const getStoreItem = async (medium: Lang, slug: string) => (await getStore(medium)).find((i) => i.slug === slug);
