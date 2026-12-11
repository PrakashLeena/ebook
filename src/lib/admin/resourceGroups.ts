import { partRank } from "@/shared/yearCards";

/**
 * Admin → Resources grouped by subject (docs/20 U7) — pure helpers, unit-tested.
 * Sections start collapsed when there are more than AUTO_COLLAPSE_OVER subjects; which sections are
 * open lives in the URL (`?open=id,id`), so a reload or a shared link shows the same view.
 */
export const AUTO_COLLAPSE_OVER = 5;
/** Rows loaded per open group; "Show more" raises it to GROUP_ROWS_MORE. */
export const GROUP_ROWS = 50;
export const GROUP_ROWS_MORE = 500;
/** Open groups that load rows in one request (each is one indexed query). */
export const MAX_OPEN_GROUPS = 12;

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const LEVEL_ORDER = ["al", "ol", "grade"];

/** `?open=` → ids (invalid entries dropped); null when the parameter is absent (use the default). */
export function parseOpen(raw: string | undefined): string[] | null {
  if (raw === undefined) return null;
  return [...new Set(raw.split(",").filter((s) => OBJECT_ID.test(s)))].slice(0, MAX_OPEN_GROUPS);
}

/** Which groups are open: the explicit list, else all of them when there are ≤ 5 subjects, else none. */
export function openGroups(allIds: readonly string[], explicit: readonly string[] | null): Set<string> {
  if (explicit) return new Set(explicit.filter((id) => allIds.includes(id)));
  return allIds.length > AUTO_COLLAPSE_OVER ? new Set() : new Set(allIds);
}

/** The explicit `open` list after clicking group `id`'s header. */
export function toggledOpen(allIds: readonly string[], explicit: readonly string[] | null, id: string): string[] {
  const now = openGroups(allIds, explicit);
  if (now.has(id)) now.delete(id);
  else now.add(id);
  return allIds.filter((x) => now.has(x)).slice(0, MAX_OPEN_GROUPS);
}

export type GroupMeta = { id: string; name: string; level: string; total: number; papers: number };

/** Level (A/L, O/L, Grades) then subject name. */
export function orderGroups<T extends { level: string; name: string }>(groups: readonly T[]): T[] {
  const rank = (l: string) => {
    const i = LEVEL_ORDER.indexOf(l);
    return i === -1 ? LEVEL_ORDER.length : i;
  };
  return [...groups].sort((a, b) => rank(a.level) - rank(b.level) || a.name.localeCompare(b.name));
}

/** Inside a group: year descending (undated last), then full / parts / marking scheme / answers. */
export function sortGroupRows<T extends { year?: number | null; part?: string | null; title?: string }>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      (b.year ?? -Infinity) - (a.year ?? -Infinity) ||
      partRank(a.part) - partRank(b.part) ||
      (a.title ?? "").localeCompare(b.title ?? ""),
  );
}
