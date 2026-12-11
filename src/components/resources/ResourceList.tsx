import type { Lang } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { groupYearCards } from "@/shared/yearCards";

import { PaperCard } from "./PaperCard";
import { YearPaperRow } from "./YearPaperRow";
import type { RowStrings } from "./ResourceRow";

/** Compact card grid (docs/14 R5.1); `papers-list` lets the grid ⇄ list toggle restyle it. */
const PAPER_GRID = "card-grid papers-list";

/**
 * docs/20 U2: one card per year (newest first) holding that year's paper and its marking scheme
 * (order: full / parts, marking scheme, answers). 1 column on phones, 2–3 on wide screens; the year
 * is the card's `<h3>` so screen-reader users can jump by year. Rows keep Preview + Download.
 */
export function ResourceList({ rows, lang, strings }: { rows: RowView[]; lang: Lang; strings: RowStrings }) {
  const groups = groupYearCards(rows);
  return (
    <div className="year-cards">
      {groups.map((g) => (
        <section key={g.year ?? "undated"} className="year-card card rounded-2xl" aria-label={g.year ? String(g.year) : undefined}>
          {g.year ? <h3 className="year-card__head">{g.year}</h3> : null}
          <ul className="year-card__rows">
            {g.rows.map((row) => (
              <YearPaperRow key={row.id} row={row} lang={lang} strings={strings} />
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
