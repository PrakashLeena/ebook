import "server-only";

import { createHash } from "node:crypto";

import { revalidateTag } from "next/cache";
import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Category, McqAttempt, McqSet, Resource, Subject } from "@/lib/db/models";
import { ELABORATIONS } from "@/shared/categories";
import { getObjectBytes } from "@/lib/r2/objects";
import { PRACTICE_TAG, practiceSetTag, resourceTag, SITEMAP_TAG } from "@/lib/db/queries/tags";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env.public";
import { type DraftQuestion, type McqDraft, canPublish, draftFromHtml, draftFromJson, hasErrors } from "@/lib/mcq/draft";
import { dataImageSrcs } from "@/lib/mcq/html";
import { deleteKeys, IMMUTABLE_CACHE, listKeys, putObject } from "@/lib/r2/objects";
import { publicObjectUrl } from "@/lib/r2/keys";
import { audit } from "@/lib/security/audit";
import { pingIndexNow } from "@/lib/seo/indexnow";
import type { z } from "zod";
import type { mcqUploadSchema } from "@/lib/validation/mcq.schema";
import { ALWAYS_FREE_CATEGORY_SLUGS } from "@/shared/categories";
import { MEDIUM_SLUG_WORD } from "@/shared/i18n/labels";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { MCQ_DEFAULT_DURATION_SEC, practiceUrl } from "@/shared/mcq";

import { type Actor, AdminError } from "./resources";

type UploadInput = z.infer<typeof mcqUploadSchema>;

const now = { expire: 0 };
const mcqPrefix = (setId: string) => `mcq/${setId}/`;
const publicBase = () => publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL?.replace(/\/+$/, "");
/** Only images we put under mcq/ on our own CDN survive sanitising (plus data: during upload). */
const imageOrigins = () => {
  const base = publicBase();
  return base ? [`${base}/mcq`] : [];
};

function revalidatePractice(slug: string, paperId: string) {
  revalidateTag(PRACTICE_TAG, now);
  revalidateTag(practiceSetTag(slug), now);
  revalidateTag(resourceTag(paperId), now); // "Practice this paper" button
  revalidateTag(SITEMAP_TAG, now);
}

/** Past papers an MCQ set can belong to (A/L + O/L, not archived), newest first, + whether one exists. */
export async function mcqPaperOptions(q?: string) {
  await connectDb();
  const cats = await Category.find({ slug: trusted({ $in: [...ALWAYS_FREE_CATEGORY_SLUGS] }) }, { _id: 1 }).lean();
  const filter: Record<string, unknown> = {
    level: trusted({ $in: ["al", "ol"] }),
    categoryId: trusted({ $in: cats.map((c) => c._id) }),
    part: trusted({ $in: ["full", "part-1"] }),
    status: trusted({ $ne: "archived" as const }),
  };
  const rows = await Resource.find(filter, { title: 1, year: 1, medium: 1, level: 1, part: 1, status: 1, slug: 1 })
    .sort({ year: -1, medium: 1 })
    .limit(600)
    .lean();
  const sets = await McqSet.find({ paperId: trusted({ $in: rows.map((r) => r._id) }), origin: trusted({ $ne: "elaboration" as const }) }, { paperId: 1, slug: 1 }).lean();
  const setFor = new Map(sets.map((s) => [String(s.paperId), s.slug]));
  const needle = q?.toLowerCase();
  return rows
    .map((r) => ({
      id: String(r._id),
      title: r.title.en,
      year: r.year ?? null,
      medium: r.medium as Lang,
      status: r.status,
      setSlug: setFor.get(String(r._id)) ?? null,
    }))
    .filter((r) => !needle || `${r.title} ${r.year ?? ""} ${r.medium}`.toLowerCase().includes(needle));
}

async function loadPaper(paperId: string) {
  const paper = await Resource.findOne(
    { _id: new Types.ObjectId(paperId), level: trusted({ $in: ["al", "ol"] as ("al" | "ol")[] }), status: trusted({ $ne: "archived" as const }) },
    { title: 1, slug: 1, level: 1, subjectId: 1, medium: 1, year: 1 },
  ).lean();
  if (!paper) throw new AdminError(400, "Pick an A/L or O/L past paper that is not archived");
  return paper;
}

/**
 * An elaboration (free HTML notes/video, A/L or O/L) that may feed MCQ Practice. Its id is stored
 * in McqSet.paperId, so one elaboration has at most one derived set.
 */
async function loadElaboration(id: string) {
  const cat = await Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean();
  const doc = await Resource.findOne(
    { _id: new Types.ObjectId(id), categoryId: cat?._id, format: trusted({ $in: ["html-notes", "html-video"] as ("html-notes" | "html-video")[] }), status: trusted({ $ne: "archived" as const }) },
    { title: 1, slug: 1, level: 1, subjectId: 1, medium: 1, year: 1, isPaid: 1, r2Key: 1 },
  ).lean();
  if (!doc) throw new AdminError(404, "Elaboration HTML not found");
  if (doc.level !== "al" && doc.level !== "ol") throw new AdminError(400, "Only A/L and O/L elaborations can be shown in MCQ Practice");
  if (doc.isPaid) throw new AdminError(400, "Paid elaborations can't be shown in the free MCQ Practice section");
  return doc;
}

/** Admin-only: the stored HTML of an elaboration (the browser converts it, see ElabPracticeToggle). */
export async function elaborationSourceHtml(id: string): Promise<string> {
  await connectDb();
  const doc = await loadElaboration(id);
  const bytes = await getObjectBytes("private", doc.r2Key);
  return new TextDecoder("utf-8").decode(bytes);
}

export type ElaborationPracticeState = { setId: string; status: "draft" | "published" };

/** elaboration id → its derived Practice set (if one exists). */
export async function elaborationPracticeStates(ids: string[]): Promise<Map<string, ElaborationPracticeState>> {
  if (!ids.length) return new Map();
  await connectDb();
  const rows = await McqSet.find({ origin: "elaboration", paperId: trusted({ $in: ids.map((i) => new Types.ObjectId(i)) }) }, { paperId: 1, status: 1 }).lean();
  return new Map(rows.map((r) => [String(r.paperId), { setId: String(r._id), status: r.status as "draft" | "published" }]));
}

/** Toggle OFF: hide the derived set (kept as a draft so turning it ON again is instant). */
export async function hideElaborationPractice(id: string, actor: Actor) {
  await connectDb();
  const set = await McqSet.findOne({ origin: "elaboration", paperId: new Types.ObjectId(id) }, { _id: 1, status: 1 }).lean();
  if (!set) return { id, status: "draft" as const };
  if (set.status === "draft") return { id, status: "draft" as const };
  await setMcqStatus(String(set._id), "draft", actor);
  return { id, status: "draft" as const };
}

/** Toggle ON without a new conversion: publish the existing derived set. Null when none exists yet. */
export async function showExistingElaborationPractice(id: string, actor: Actor) {
  await connectDb();
  await loadElaboration(id);
  const set = await McqSet.findOne({ origin: "elaboration", paperId: new Types.ObjectId(id) }, { _id: 1, status: 1 }).lean();
  if (!set) return null;
  if (set.status !== "published") await setMcqStatus(String(set._id), "published", actor);
  return { id, status: "published" as const };
}

export function buildDraft(input: Pick<UploadInput, "format" | "source" | "images">): McqDraft {
  const opts = { imageOrigins: imageOrigins() };
  return input.format === "json" ? draftFromJson(input.source, input.images ?? {}, opts) : draftFromHtml(input.source, opts);
}

/** The preview the admin sees (no data: payloads — just sizes). */
export function draftPreview(d: McqDraft) {
  return {
    issues: d.issues,
    titleHint: d.titleHint ?? null,
    yearHint: d.yearHint ?? null,
    durationSec: d.durationSec ?? null,
    canPublish: canPublish(d),
    questions: d.questions.map((q) => ({
      n: q.n,
      text: q.html.replace(/<img src="data:[^"]+"/g, '<img src=""'),
      options: q.options.map((o) => ({ key: o.key, text: o.html.replace(/<img src="data:[^"]+"/g, '<img src=""') })),
      answer: q.answer,
      explanation: q.explanation ? q.explanation.replace(/<img src="data:[^"]+"/g, '<img src=""') : null,
      layout: q.layout,
      images: dataImageSrcs(q.html + q.options.map((o) => o.html).join("") + (q.explanation ?? "")).length,
    })),
  };
}

/** Move every data: image into R2 (public, immutable, content-addressed) and rewrite the HTML. */
async function storeImages(setId: string, questions: DraftQuestion[]): Promise<{ questions: DraftQuestion[]; keys: string[] }> {
  const base = publicBase();
  const keys = new Set<string>();
  const urlFor = new Map<string, string>();
  const all = questions.flatMap((q) => [q.html, ...q.options.map((o) => o.html), q.explanation ?? ""]);
  const srcs = [...new Set(all.flatMap(dataImageSrcs))];
  if (srcs.length && !base) throw new AdminError(500, "NEXT_PUBLIC_R2_PUBLIC_BASE_URL is not set — cannot store question images");
  for (const src of srcs) {
    const m = /^data:image\/([a-z]+);base64,(.+)$/.exec(src);
    if (!m) continue;
    const bytes = Buffer.from(m[2], "base64");
    const ext = m[1] === "jpeg" ? "jpg" : m[1];
    const key = `${mcqPrefix(setId)}${createHash("sha256").update(bytes).digest("hex").slice(0, 20)}.${ext}`;
    if (!keys.has(key)) await putObject("public", key, bytes, { contentType: `image/${m[1]}`, cacheControl: IMMUTABLE_CACHE });
    keys.add(key);
    urlFor.set(src, publicObjectUrl(base!, key));
  }
  const swap = (html: string) => (urlFor.size ? html.replace(/<img src="(data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+)"/g, (all, s: string) => (urlFor.has(s) ? `<img src="${urlFor.get(s)}"` : all)) : html);
  return {
    keys: [...keys],
    questions: questions.map((q) => ({
      ...q,
      html: swap(q.html),
      options: q.options.map((o) => ({ ...o, html: swap(o.html) })),
      explanation: q.explanation ? swap(q.explanation) : undefined,
    })),
  };
}

async function uniqueSetSlug(base: string, selfId?: Types.ObjectId) {
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const taken = await McqSet.exists({ slug, ...(selfId ? { _id: trusted({ $ne: selfId }) } : {}) });
    if (!taken) return slug;
  }
  throw new AdminError(409, "Could not find a free URL for this set");
}

/**
 * Save (create or replace) the set of a past paper. Re-parses the upload on the server, refuses
 * errors, refuses publishing while a question has no answer, stores images in R2, then revalidates.
 */
export async function saveMcqSet(input: UploadInput, actor: Actor, opts: { elaboration?: boolean } = {}) {
  await connectDb();
  const draft = buildDraft(input);
  if (hasErrors(draft)) throw new AdminError(400, `Fix the errors first: ${draft.issues.filter((i) => i.level === "error")[0]?.message ?? ""}`);
  if (input.publish && !canPublish(draft)) throw new AdminError(400, "Every question needs an answer before publishing (save as draft instead)");

  const paper = opts.elaboration ? await loadElaboration(input.paperId) : await loadPaper(input.paperId);
  const subject = await Subject.findById(paper.subjectId, { slug: 1 }).lean();
  if (!subject) throw new AdminError(400, "The paper's subject is missing");

  const existing = await McqSet.findOne({ paperId: paper._id }, { _id: 1, slug: 1, status: 1, publishedAt: 1 }).lean();
  const setId = existing?._id ?? new Types.ObjectId();
  const stored = await storeImages(String(setId), draft.questions);

  const title = Object.fromEntries(LANGS.map((l) => [l, `${paper.title[l]} — ${t(l, "sectionPractice")}`])) as Record<Lang, string>;
  const slug =
    existing?.slug ??
    (await uniqueSetSlug(`${paper.year ?? "paper"}-${paper.level}-${subject.slug}-mcq-${MEDIUM_SLUG_WORD[paper.medium as Lang]}-medium`));
  const status = input.publish ? "published" : (existing?.status ?? "draft");
  const doc = {
    slug,
    level: paper.level as "al" | "ol",
    subjectId: paper.subjectId,
    medium: paper.medium,
    year: paper.year ?? undefined,
    paperId: paper._id,
    title,
    durationSec: input.durationSec ?? draft.durationSec ?? MCQ_DEFAULT_DURATION_SEC,
    questions: stored.questions.map((q) => ({ ...q, answer: q.answer ?? undefined })),
    questionCount: stored.questions.length,
    status,
    practiceFree: true,
    origin: opts.elaboration ? ("elaboration" as const) : ("upload" as const),
    sourceFormat: input.format,
    sourceSha256: createHash("sha256").update(input.source).digest("hex"),
    publishedAt: status === "published" ? (existing?.publishedAt ?? new Date()) : undefined,
    ...(existing ? {} : { createdBy: Types.ObjectId.isValid(actor.id) ? new Types.ObjectId(actor.id) : undefined }),
  };
  await McqSet.replaceOne({ _id: setId }, { ...doc, _id: setId, ...(existing ? {} : { createdAt: new Date() }), updatedAt: new Date() }, { upsert: true, runValidators: true });

  // Images the previous version used but this one doesn't.
  if (existing) {
    const keep = new Set(stored.keys);
    const stale = (await listKeys("public", mcqPrefix(String(setId)))).filter((k) => !keep.has(k));
    if (stale.length) await deleteKeys("public", stale).catch((err) => console.error("mcq: stale image cleanup failed", err instanceof Error ? err.message : err));
  }

  await audit({
    actorId: actor.id,
    action: existing ? "mcq.update" : "mcq.create",
    targetType: "McqSet",
    targetId: String(setId),
    after: { slug, paperId: String(paper._id), questions: doc.questionCount, status, images: stored.keys.length },
    ipHash: actor.ipHash,
    ua: actor.ua,
  });
  revalidatePractice(slug, String(paper._id));
  if (status === "published") await pingIndexNow([practiceUrl(paper.medium, slug)]);
  return { id: String(setId), slug, status, questions: doc.questionCount, images: stored.keys.length, warnings: draft.issues.filter((i) => i.level === "warning").length };
}

export async function setMcqStatus(id: string, status: "draft" | "published", actor: Actor) {
  await connectDb();
  const set = await McqSet.findById(id, { slug: 1, paperId: 1, status: 1, medium: 1, questions: { answer: 1 }, publishedAt: 1 }).lean();
  if (!set) throw new AdminError(404, "Set not found");
  if (status === "published" && set.questions.some((q) => !q.answer)) throw new AdminError(400, "Every question needs an answer before publishing");
  await McqSet.updateOne({ _id: set._id }, { status, ...(status === "published" && !set.publishedAt ? { publishedAt: new Date() } : {}) });
  await audit({ actorId: actor.id, action: status === "published" ? "mcq.publish" : "mcq.unpublish", targetType: "McqSet", targetId: id, before: { status: set.status }, after: { status }, ipHash: actor.ipHash, ua: actor.ua });
  revalidatePractice(set.slug, String(set.paperId));
  await pingIndexNow([practiceUrl(set.medium, set.slug)]);
  return { id, status };
}

/** Hard delete: the set, its images and its saved attempts. */
export async function deleteMcqSet(id: string, actor: Actor) {
  await connectDb();
  const set = await McqSet.findById(id, { slug: 1, paperId: 1, medium: 1, questionCount: 1 }).lean();
  if (!set) throw new AdminError(404, "Set not found");
  const keys = await listKeys("public", mcqPrefix(id));
  if (keys.length) await deleteKeys("public", keys);
  await McqSet.deleteOne({ _id: set._id });
  const attempts = await McqAttempt.deleteMany({ setId: set._id });
  await audit({ actorId: actor.id, action: "mcq.delete", targetType: "McqSet", targetId: id, before: { slug: set.slug, questions: set.questionCount, images: keys.length, attempts: attempts.deletedCount }, ipHash: actor.ipHash, ua: actor.ua });
  revalidatePractice(set.slug, String(set.paperId));
  await pingIndexNow([practiceUrl(set.medium, set.slug)]);
  return { id, images: keys.length, attempts: attempts.deletedCount };
}

/** Admin list (newest first). */
export async function listMcqSets() {
  await connectDb();
  const sets = await McqSet.find({}, { slug: 1, title: 1, medium: 1, year: 1, status: 1, questionCount: 1, durationSec: 1, updatedAt: 1, paperId: 1, origin: 1 }).sort({ updatedAt: -1 }).limit(300).lean();
  const counts = await McqAttempt.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { setId: trusted({ $in: sets.map((s) => s._id) }) } },
    { $group: { _id: "$setId", n: { $sum: 1 } } },
  ]);
  const attempts = new Map(counts.map((c) => [String(c._id), c.n]));
  return sets.map((s) => ({
    id: String(s._id),
    slug: s.slug,
    paperId: String(s.paperId),
    origin: (s.origin ?? "upload") as "upload" | "elaboration",
    title: s.title.en,
    medium: s.medium as Lang,
    year: s.year ?? null,
    status: s.status,
    questions: s.questionCount,
    durationSec: s.durationSec,
    attempts: attempts.get(String(s._id)) ?? 0,
    updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : null,
  }));
}
