/**
 * Cache tags for public data. Admin actions must call `revalidateTag(tag, "max")` for every
 * tag they affect (Phase 6):
 *   - subjects / categories / sources / presets changed  → CATALOG_TAG
 *   - a resource created / published / archived / moved → resourcesTag(subjectId) + RESOURCE_STATS_TAG
 */
export const CATALOG_TAG = "catalog";
export const RESOURCE_STATS_TAG = "resource-stats";
export const resourcesTag = (subjectId: string) => `resources:${subjectId}`;

/** ISR window for public pages and cached queries (seconds). */
export const PUBLIC_REVALIDATE = 3600;
