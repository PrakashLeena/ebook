/**
 * "Paper" counts (docs/20 U1): a subject with 15 question papers and 15 marking schemes has
 * 15 papers. Marking schemes and answers are still files (ZIPs, lists) — they just are not counted as papers.
 */
export const NON_PAPER_PARTS = ["marking-scheme", "answers"] as const;

export const isQuestionPaper = (part: string | undefined | null): boolean => !(NON_PAPER_PARTS as readonly string[]).includes(part ?? "");

export const countPapers = (items: readonly { part?: string | null }[]): number => items.reduce((n, i) => n + (isQuestionPaper(i.part) ? 1 : 0), 0);
