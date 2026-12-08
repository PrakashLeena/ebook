import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { PaperCard } from "./PaperCard";
import type { RowStrings } from "./ResourceRow";

/** Compact card grid (docs/14 R5.1); `papers-list` lets the grid ⇄ list toggle restyle it. */
const PAPER_GRID = "card-grid papers-list";

/**
 * Rows grouped by year (desc) with sticky year headers. Rows arrive pre-sorted.
 * docs/18 S4: in grid view the groups dissolve (`display: contents`) into one dense grid — every
 * cover already shows its year big — and the headers stay for screen readers; list view keeps them.
 */
export function ResourceList({ rows, lang, strings }: { rows: RowView[]; lang: Lang; strings: RowStrings }) {
  const groups: { year?: number; rows: RowView[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && last.year === row.year) last.rows.push(row);
    else groups.push({ year: row.year, rows: [row] });
  }

  return (
    <div className="year-groups card-grid">
      {groups.map((g) => (
        <section key={g.year ?? "undated"} className="year-group" aria-label={g.year ? String(g.year) : undefined}>
          {g.year ? (
            <h3 className="year-group__head sticky top-14 z-10 -mx-4 bg-paper/75 px-4 lg:top-16 lg:-mx-8 lg:px-8 pt-3 pb-1.5 text-[13px] font-extrabold tracking-wide text-ink-2 backdrop-blur-md">
              {g.year}
            </h3>
          ) : (
            <div className="year-group__head h-3" />
          )}
          <ul className={PAPER_GRID}>
            {g.rows.map((row) => (
              <PaperCard key={row.id} row={row} lang={lang} strings={strings} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Flat list (grade pages, already filtered). */
export function FlatResourceList({ rows, lang, strings }: { rows: RowView[]; lang: Lang; strings: RowStrings }) {
  return (
    <ul className={PAPER_GRID}>
      {rows.map((row) => (
        <PaperCard key={row.id} row={row} lang={lang} strings={strings} />
      ))}
    </ul>
  );
}
