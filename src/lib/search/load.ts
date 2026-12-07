import "server-only";

import { unstable_cache } from "next/cache";

import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { getCatalog } from "@/lib/db/queries/catalog";
import { SITEMAP_TAG } from "@/lib/db/queries/tags";
import type { Lang } from "@/shared/i18n/locales";
import type { SearchIndex } from "@/shared/search";

import { buildSearchIndex, type IndexResource } from "./build";

async function loadIndexResources(): Promise<IndexResource[]> {
  await connectDb();
  const docs = await Resource.find(
    { status: "published" },
    { slug: 1, status: 1, medium: 1, isPaid: 1, subjectId: 1, categoryId: 1, level: 1, grade: 1, year: 1, term: 1, part: 1, title: 1, customTitle: 1, format: 1, priceCents: 1 },
  ).lean();
  return docs.map((r) => ({
    id: String(r._id),
    slug: r.slug,
    status: r.status,
    medium: r.medium,
    isPaid: r.isPaid,
    subjectId: String(r.subjectId),
    categoryId: String(r.categoryId),
    level: r.level,
    grade: r.grade ?? undefined,
    year: r.year ?? undefined,
    term: r.term ?? undefined,
    part: r.part,
    title: { ta: r.title?.ta ?? "", en: r.title?.en ?? "", si: r.title?.si ?? "" },
    customTitle: r.customTitle ? { ta: r.customTitle.ta ?? undefined, en: r.customTitle.en ?? undefined, si: r.customTitle.si ?? undefined } : undefined,
    format: r.format ?? "pdf",
    priceCents: r.priceCents ?? undefined,
  }));
}

/**
 * Per-language index, cached 1 h and revalidated with the sitemap tag (every publish / unpublish
 * in admin already revalidates it), so drafts and archived items never appear.
 */
export const getSearchIndex = (lang: Lang): Promise<SearchIndex> =>
  unstable_cache(async () => buildSearchIndex(await getCatalog(), await loadIndexResources(), lang), ["search-index-v1", lang], {
    tags: [SITEMAP_TAG],
    revalidate: 3600,
  })();
