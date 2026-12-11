/** docs/20 U2: one card per year — the paper parts first, then the marking scheme, then answers. */
const PART_ORDER = ["full", "part-1", "part-2", "part-3", "marking-scheme", "answers"] as const;

export const partRank = (part: string | null | undefined): number => {
  const i = PART_ORDER.indexOf(part as (typeof PART_ORDER)[number]);
  return i === -1 ? PART_ORDER.length : i;
};

export type YearCardGroup<T> = { year?: number; rows: T[] };

/**
 * Groups rows by year, newest first (undated last). Inside a year the order is
 * full / part-1 / part-2 / part-3, marking-scheme, answers; ties keep the incoming order.
 * A year with only a paper (or only a scheme) still gets its card; nothing is padded.
 */
export function groupYearCards<T extends { year?: number | null; part?: string | null }>(rows: readonly T[]): YearCardGroup<T>[] {
  const byYear = new Map<number | undefined, T[]>();
  for (const r of rows) {
    const key = r.year ?? undefined;
    const list = byYear.get(key);
    if (list) list.push(r);
    else byYear.set(key, [r]);
  }
  const years = [...byYear.keys()].sort((a, b) => (a === undefined ? 1 : b === undefined ? -1 : b - a));
  return years.map((year) => {
    const list = byYear.get(year) ?? [];
    return { year, rows: list.map((r, i) => ({ r, i })).sort((x, y) => partRank(x.r.part) - partRank(y.r.part) || x.i - y.i).map((x) => x.r) };
  });
}
