import "server-only";

import { revalidateTag } from "next/cache";

import { CATALOG_TAG, RESOURCE_STATS_TAG, resourcesTag } from "@/lib/db/queries/tags";

/**
 * Expire public caches immediately after an admin change ({ expire: 0 }), so the very next
 * visitor sees it — not stale-while-revalidate. Route handlers can't use updateTag().
 */
const now = { expire: 0 };

/** A resource of these subjects was created / changed / moved / published. */
export function revalidateResources(...subjectIds: (string | undefined | null)[]) {
  for (const id of new Set(subjectIds.filter(Boolean) as string[])) revalidateTag(resourcesTag(id), now);
  revalidateTag(RESOURCE_STATS_TAG, now);
}

/** Subjects / categories / sources / presets changed (stream pages, tabs, chips, presets). */
export function revalidateCatalog() {
  revalidateTag(CATALOG_TAG, now);
}
