import type { Lang } from "@/shared/i18n/locales";

export type PaperCoverProps = {
  subject: string;
  year?: number;
  type: string;
  medium: string;
  lang: Lang;
  variant?: "paper" | "answer";
};

/** CSS-only text cover for exam papers; the cover itself is never a thumbnail image. */
export function PaperCover({
  subject,
  year,
  type,
  medium,
  lang,
  variant = "paper",
}: PaperCoverProps) {
  return (
    <div className={`paper-cover paper-cover--${variant}`} lang={lang} aria-label={[subject, year, type, medium].filter(Boolean).join(" · ")}>
      <span className="paper-cover__subject">{subject}</span>
      {year != null ? <span className="paper-cover__year">{year}</span> : null}
      <span className="paper-cover__type">{type}</span>
      <span className="paper-cover__medium">{medium}</span>
    </div>
  );
}
