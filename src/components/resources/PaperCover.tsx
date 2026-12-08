import type { Lang } from "@/shared/i18n/locales";

export type PaperCoverProps = {
  subject: string;
  year?: number;
  type: string;
  medium: string;
  lang: Lang;
  variant?: "paper" | "answer";
  /** Colour of the type chip in compact grids (docs/18 S4). */
  kind?: PaperKind;
};

export type PaperKind = "past" | "ms" | "p1" | "p2" | "p3";

/** CSS-only text cover for exam papers; the cover itself is never a thumbnail image. */
export function PaperCover({
  subject,
  year,
  type,
  medium,
  lang,
  variant = "paper",
  kind,
}: PaperCoverProps) {
  return (
    <div className={`paper-cover paper-cover--${variant}`} lang={lang} aria-label={[subject, year, type, medium].filter(Boolean).join(" · ")}>
      <span className="paper-cover__subject">{subject}</span>
      {year != null ? <span className="paper-cover__year">{year}</span> : null}
      <span className="paper-cover__type" data-kind={kind}>
        {type}
      </span>
      <span className="paper-cover__medium">{medium}</span>
    </div>
  );
}

/**
 * Text cover for books without a cover image (docs/11 §4.1): subject, title and medium on the ruled
 * paper cover, with a gold "BOOK" ribbon. Decorative — the card's own title is the accessible name.
 */
export function BookCover({ subject, title, medium, ribbon, lang }: { subject: string; title: string; medium: string; ribbon: string; lang: Lang }) {
  return (
    <div aria-hidden className="paper-cover paper-cover--book" lang={lang}>
      <span className="paper-cover__ribbon">{ribbon}</span>
      <span className="paper-cover__type">{subject}</span>
      <span className="paper-cover__title">{title}</span>
      <span className="paper-cover__medium">{medium}</span>
    </div>
  );
}
