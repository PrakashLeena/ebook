import type { McqAnswers, McqResult } from "@/shared/mcq";

/** What grading needs from a stored question. */
export type GradeQuestion = { n: number; answer: string | null; marks: number; explanation?: string; options?: { key: string }[] };

/**
 * Server-side grading (docs/18 S5). Pure. Answers for unknown question numbers are ignored; a
 * question without an answer key (drafts only — publishing requires one) scores nothing.
 */
export function gradeAttempt(
  questions: GradeQuestion[],
  answers: McqAnswers,
  timing: { startedAt: number; submittedAt: number; durationSec: number },
): Omit<McqResult, "saved"> {
  let score = 0;
  let total = 0;
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  const review = questions.map((q) => {
    const your = typeof answers[String(q.n)] === "string" ? answers[String(q.n)] : null;
    const answer = q.answer ?? "";
    const ok = your != null && (answer === "0" ? !!q.options?.some((o) => o.key === your) : your === q.answer);
    total += q.marks;
    if (your == null) unanswered++;
    else if (ok) {
      correct++;
      score += q.marks;
    } else wrong++;
    return { n: q.n, your, answer, correct: ok, marks: q.marks, ...(q.explanation ? { explanation: q.explanation } : {}) };
  });
  const elapsed = Math.max(0, Math.round((timing.submittedAt - timing.startedAt) / 1000));
  return {
    score,
    total,
    correct,
    wrong,
    unanswered,
    percent: total ? Math.round((score / total) * 1000) / 10 : 0,
    timeUsedSec: Math.min(elapsed, timing.durationSec),
    overtime: elapsed > timing.durationSec + OVERTIME_GRACE_SEC,
    review,
  };
}

/** Slack for the network round trip of an auto-submit at 0:00. */
export const OVERTIME_GRACE_SEC = 90;
