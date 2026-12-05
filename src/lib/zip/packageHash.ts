import { createHash } from "node:crypto";

/**
 * Cache key of a ZIP bundle (docs/04-downloads.md §4): sha256(sortedIds.join(",") + ":" + maxUpdatedAt).
 * Same files (any order) → same hash; any edit to a file bumps updatedAt → new hash → rebuild.
 * `layout` (the ZIP's root folder name) is appended when given: the same files requested as a
 * range ZIP and as a stream package produce different folder layouts, so they are cached apart.
 */
export function packageHash(resourceIds: string[], maxUpdatedAt: Date, layout?: string): string {
  const ids = [...new Set(resourceIds.map((id) => id.toLowerCase()))].sort();
  const base = `${ids.join(",")}:${maxUpdatedAt.toISOString()}`;
  return createHash("sha256")
    .update(layout ? `${base}:${layout}` : base)
    .digest("hex");
}

/** Only free files go into ZIPs; paid matches are reported so the UI can offer "Buy separately". */
export function splitFreePaid<T extends { isPaid: boolean; bucket?: string }>(resources: T[]): { free: T[]; paid: T[] } {
  const free: T[] = [];
  const paid: T[] = [];
  // Free elaborations live in the private bucket (sign-in only): never in a public ZIP.
  for (const r of resources) (r.isPaid || r.bucket === "private" ? paid : free).push(r);
  return { free, paid };
}

/** "Combined Mathematics" → "Combined-Mathematics" (ASCII folder/file names inside ZIPs). */
export const asciiName = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "files";
