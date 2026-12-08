/**
 * Cache tags for public data. Admin actions must call `revalidateTag(tag, "max")` for every
 * tag they affect (Phase 6):
 *   - subjects / categories / sources / presets changed  → CATALOG_TAG
 *   - a resource created / published / archived / moved → resourcesTag(subjectId) + RESOURCE_STATS_TAG
 */
export const CATALOG_TAG = "catalog";
export const RESOURCE_STATS_TAG = "resource-stats";
export const resourcesTag = (subjectId: string) => `resources:${subjectId}`;

/** One resource page (docs/09 §B7): edits, paid toggle, archive, thumbnail. */
export const resourceTag = (resourceId: string) => `resource:${resourceId}`;
/** slug → resource lookup (current or previous slug). Revalidate old + new slugs on a change. */
export const resourceSlugTag = (slug: string) => `resource-slug:${slug}`;
/** MCQ Practice sets (docs/18 S5): subject lists, paper buttons, practice pages. */
export const PRACTICE_TAG = "practice";
export const practiceSetTag = (slug: string) => `practice:${slug}`;
/** Sitemaps (catalog + resource pages). */
export const SITEMAP_TAG = "sitemap";

/** ISR window for resource pages (seconds). */
export const RESOURCE_PAGE_REVALIDATE = 86400;

/** ISR window for public pages and cached queries (seconds). */
export const PUBLIC_REVALIDATE = 3600;
