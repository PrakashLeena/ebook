import "server-only";

import { revalidateTag } from "next/cache";

import {
  CATALOG_TAG,
  RESOURCE_STATS_TAG,
  resourcesTag,
  resourceSlugTag,
  resourceTag,
  SITEMAP_TAG,
} from "@/lib/db/queries/tags";
import type { Lang } from "@/shared/i18n/locales";
import { resetGoneSlugs } from "@/lib/seo/gone";
import { pingIndexNow } from "@/lib/seo/indexnow";
import { relatedHubPaths } from "@/lib/seo/yearHub";
import { resourceUrl } from "@/shared/urls";

/**
 * Expire public caches immediately after an admin change ({ expire: 0 }), so the very next
 * visitor sees it — not stale-while-revalidate. Route handlers can't use updateTag().
 */
const now = { expire: 0 };

/**
 * A resource of these subjects was created / changed / moved / published. Subject lists, the
 * sibling / other-medium / nearby-year blocks of every resource page of the subject (they read
 * the same resources:<subjectId> cache entries) and the sitemap all refresh.
 */
export function revalidateResources(...subjectIds: (string | undefined | null)[]) {
  for (const id of new Set(subjectIds.filter(Boolean) as string[])) revalidateTag(resourcesTag(id), now);
  revalidateTag(RESOURCE_STATS_TAG, now);
  revalidateTag(SITEMAP_TAG, now);
}

/** Subjects / categories / sources / presets changed (stream pages, tabs, chips, presets). */
export function revalidateCatalog() {
  revalidateTag(CATALOG_TAG, now);
  revalidateTag(SITEMAP_TAG, now);
}

/** What a changed resource looked like before / after, for page revalidation and IndexNow. */
export type ResourcePageChange = {
  id: string;
  /** Every slug that may have a cached lookup: current, previous and the one before the edit. */
  slugs: string[];
  before?: { slug: string; medium: Lang; isPaid: boolean; status: string; elaboration?: boolean };
  after: { slug: string; medium: Lang; isPaid: boolean; status: string; elaboration?: boolean };
};

/**
 * docs/09 §B7: refresh the resource page itself (resource:<id>), every slug lookup that may now
 * point elsewhere, and the sitemap; then ping IndexNow for URLs that appeared, moved or went away.
 */
export async function revalidateResourcePages(changes: ResourcePageChange[]) {
  const urls = new Set<string>();
  for (const c of changes) {
    revalidateTag(resourceTag(c.id), now);
    for (const slug of new Set(c.slugs.filter(Boolean))) revalidateTag(resourceSlugTag(slug), now);

    if (c.before?.status !== c.after.status && (c.before?.status === "archived" || c.after.status === "archived")) {
      resetGoneSlugs(); // this instance's 410 set; others refresh within 5 minutes
    }
    const wasPublic = c.before?.status === "published";
    const isPublic = c.after.status === "published";
    const beforeUrl = c.before ? resourceUrl(c.before) : undefined;
    const afterUrl = resourceUrl(c.after);
    if (isPublic && (!wasPublic || beforeUrl !== afterUrl)) urls.add(afterUrl); // new or moved
    if (wasPublic && beforeUrl && (!isPublic || beforeUrl !== afterUrl)) urls.add(beforeUrl); // gone or redirected
    if (isPublic && wasPublic && beforeUrl === afterUrl) urls.add(afterUrl); // content edit
  }
  if (changes.length > 0) revalidateTag(SITEMAP_TAG, now);
  // docs/18 S6: a newly public / edited paper also refreshes its subject page and year hub for crawlers.
  const live = changes.filter((c) => c.after.status === "published").map((c) => c.id);
  if (urls.size > 0 && live.length > 0) for (const p of await relatedHubPaths(live)) urls.add(p);
  return pingIndexNow([...urls]);
}
