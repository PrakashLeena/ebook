import "server-only";

import { Types } from "mongoose";
import { unstable_cache } from "next/cache";
import { cache } from "react";

import { connectDb } from "@/lib/db/connect";
import { McqAttempt, McqSet } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import type { GradeQuestion } from "@/lib/mcq/grade";
import { type L3, LANGS, type Lang } from "@/shared/i18n/locales";
import type { McqLayout, McqQuestionPublic } from "@/shared/mcq";

import { PRACTICE_TAG, practiceSetTag, PUBLIC_REVALIDATE } from "./tags";

/** A published set as the practice page sees it — answers and explanations are NOT selected. */
export type PracticeSetPublic = {
  id: string;
  slug: string;
  level: "al" | "ol";
  subjectId: string;
  medium: Lang;
  year: number | null;
  paperId: string;
  title: L3;
  durationSec: number;
  questionCount: number;
  questions: McqQuestionPublic[];
  publishedAt: string | null;
  updatedAt: string | null;
};

export type PracticeSetSummary = Pick<
  PracticeSetPublic,
  "id" | "slug" | "level" | "subjectId" | "medium" | "year" | "title" | "durationSec" | "questionCount" | "paperId"
>;

/** Never includes `questions.answer` / `questions.explanation` (docs/18 S5). */
const PUBLIC_PROJECTION = {
  slug: 1,
  level: 1,
  subjectId: 1,
  medium: 1,
  year: 1,
  paperId: 1,
  title: 1,
  durationSec: 1,
  questionCount: 1,
  "questions.n": 1,
  "questions.html": 1,
  "questions.options": 1,
  "questions.marks": 1,
  "questions.layout": 1,
  publishedAt: 1,
  updatedAt: 1,
} as const;

/** Titles are generated for all three languages; the schema types them loosely. */
const l3 = (t: { ta?: string | null; en?: string | null; si?: string | null }): L3 => ({ ta: t.ta ?? "", en: t.en ?? "", si: t.si ?? "" });

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function loadSet(slug: string): Promise<PracticeSetPublic | null> {
  await connectDb();
  const s = await McqSet.findOne({ slug, status: "published" }, PUBLIC_PROJECTION).lean();
  if (!s) return null;
  return {
    id: String(s._id),
    slug: s.slug,
    level: s.level,
    subjectId: String(s.subjectId),
    medium: s.medium as Lang,
    year: s.year ?? null,
    paperId: String(s.paperId),
    title: l3(s.title),
    durationSec: s.durationSec,
    questionCount: s.questionCount,
    questions: s.questions.map((q) => ({
      n: q.n,
      html: q.html,
      options: q.options.map((o) => ({ key: o.key, html: o.html })),
      layout: (q.layout ?? "grid") as McqLayout,
      marks: q.marks ?? 1,
    })),
    publishedAt: s.publishedAt ? new Date(s.publishedAt).toISOString() : null,
    updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : null,
  };
}

/** Published set by slug (cached; refreshed by admin changes through the practice tags). */
export const getPracticeSet = cache((slug: string): Promise<PracticeSetPublic | null> => {
  if (!SLUG_RE.test(slug) || slug.length > 200) return Promise.resolve(null);
  return unstable_cache(() => loadSet(slug), ["practice-set-v1", slug], { tags: [PRACTICE_TAG, practiceSetTag(slug)], revalidate: PUBLIC_REVALIDATE })();
});

async function loadSummaries(filter: Record<string, unknown>): Promise<PracticeSetSummary[]> {
  await connectDb();
  const rows = await McqSet.find({ ...filter, status: "published" }, { slug: 1, level: 1, subjectId: 1, medium: 1, year: 1, title: 1, durationSec: 1, questionCount: 1, paperId: 1 })
    .sort({ year: -1 })
    .limit(500)
    .lean();
  return rows.map((s) => ({
    id: String(s._id),
    slug: s.slug,
    level: s.level as "al" | "ol",
    subjectId: String(s.subjectId),
    medium: s.medium as Lang,
    year: s.year ?? null,
    title: l3(s.title),
    durationSec: s.durationSec,
    questionCount: s.questionCount,
    paperId: String(s.paperId),
  }));
}

/** Published sets of one subject in one medium (the subject's MCQ Practice section). */
export const getSubjectPracticeSets = cache((subjectId: string, medium: Lang): Promise<PracticeSetSummary[]> => {
  if (!Types.ObjectId.isValid(subjectId) || !LANGS.includes(medium)) return Promise.resolve([]);
  return unstable_cache(() => loadSummaries({ subjectId: new Types.ObjectId(subjectId), medium }), ["practice-subject-v2", subjectId, medium], {
    tags: [PRACTICE_TAG],
    revalidate: PUBLIC_REVALIDATE,
  })();
});

/** Every published set in one medium (the /[lang]/practice hub, docs/19 T6), newest year first. */
export const getMediumPracticeSets = cache((medium: Lang): Promise<PracticeSetSummary[]> => {
  if (!LANGS.includes(medium)) return Promise.resolve([]);
  return unstable_cache(() => loadSummaries({ medium }), ["practice-medium-v1", medium], {
    tags: [PRACTICE_TAG],
    revalidate: PUBLIC_REVALIDATE,
  })();
});

/** The published set made from this past paper, if any ("Practice this paper"). */
export const getPaperPracticeSet = cache(async (paperId: string): Promise<PracticeSetSummary | null> => {
  if (!Types.ObjectId.isValid(paperId)) return null;
  const rows = await unstable_cache(() => loadSummaries({ paperId: new Types.ObjectId(paperId) }), ["practice-paper-v2", paperId], {
    tags: [PRACTICE_TAG],
    revalidate: PUBLIC_REVALIDATE,
  })();
  return rows[0] ?? null;
});

/** Answer key for grading — uncached, server only, published sets only. */
export async function loadAnswerKey(slug: string): Promise<{ id: string; durationSec: number; questions: GradeQuestion[] } | null> {
  if (!SLUG_RE.test(slug)) return null;
  await connectDb();
  const s = await McqSet.findOne({ slug, status: "published" }, { durationSec: 1, "questions.n": 1, "questions.answer": 1, "questions.options.key": 1, "questions.marks": 1, "questions.explanation": 1 }).lean();
  if (!s) return null;
  return {
    id: String(s._id),
    durationSec: s.durationSec,
    questions: s.questions.map((q) => ({ n: q.n, options: q.options, answer: q.answer ?? null, marks: q.marks ?? 1, ...(q.explanation ? { explanation: q.explanation } : {}) })),
  };
}

export type PracticeHistoryRow = { id: string; slug: string | null; title: L3 | null; medium: Lang | null; score: number; total: number; submittedAt: string };

/** A student's latest attempts (profile). Per user — never cached across users. */
export async function practiceHistory(userId: string, limit = 20): Promise<PracticeHistoryRow[]> {
  await connectDb();
  const rows = await McqAttempt.find({ userId }, { setId: 1, score: 1, total: 1, submittedAt: 1 }).sort({ submittedAt: -1 }).limit(limit).lean();
  const sets = await McqSet.find({ _id: trusted({ $in: [...new Set(rows.map((r) => String(r.setId)))].map((id) => new Types.ObjectId(id)) }) }, { slug: 1, title: 1, medium: 1, status: 1 }).lean();
  const byId = new Map(sets.map((s) => [String(s._id), s]));
  return rows.map((r) => {
    const s = byId.get(String(r.setId));
    const live = s && s.status === "published";
    return {
      id: String(r._id),
      slug: live ? s.slug : null,
      title: s ? l3(s.title) : null,
      medium: s ? (s.medium as Lang) : null,
      score: r.score,
      total: r.total,
      submittedAt: new Date(r.submittedAt).toISOString(),
    };
  });
}
