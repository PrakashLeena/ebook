/** MCQ Practice shapes shared by server and client (docs/18 S5). No answers in the public types. */

export const MCQ_DEFAULT_DURATION_SEC = 7200;
export const MCQ_MAX_QUESTIONS = 200;
/** Option keys: "1".."9" or "a".."h" / "A".."H". */
export const MCQ_KEY_RE = /^(?:[1-9]|[a-hA-H])$/;

/** Empty option wrappers in graph questions, including sets saved before normalization. */
export function isBlankChoice(html: string): boolean {
  return !html.replace(/<\/?(?:div|p|br|span|b|i|strong|em|small)\b[^>]*>|&nbsp;|[\s\u200b]/gi, "");
}

/** How options are laid out (from the standardized template's `o-5 / o-3 / o-1 / o-fig`). */
export type McqLayout = "row" | "grid" | "list" | "figure";

export type McqOptionPublic = { key: string; html: string };

/** What the practice page receives — never the answer or the explanation. */
export type McqQuestionPublic = { n: number; html: string; options: McqOptionPublic[]; layout: McqLayout; marks: number };

export type McqAnswers = Record<string, string>;

export type McqReviewItem = {
  n: number;
  your: string | null;
  answer: string;
  correct: boolean;
  marks: number;
  explanation?: string;
};

export type McqResult = {
  score: number;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  percent: number;
  /** Seconds between the signed start and the submit (capped at the set's duration). */
  timeUsedSec: number;
  overtime: boolean;
  saved: boolean;
  review: McqReviewItem[];
};

/** Practice URL (always in the set's own medium). */
export const practiceUrl = (medium: string, slug: string) => `/${medium}/practice/${slug}`;
