import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Category, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ElabFileError, finaliseElabAudio, finaliseElabHtml } from "@/lib/elaborations/finalise";
import { deleteObject } from "@/lib/r2/objects";
import { audit } from "@/lib/security/audit";
import type { CreateElaborationInput, ElabAdminFormat, UpdateElaborationInput } from "@/lib/validation/elaboration.schema";
import { ALWAYS_FREE_CATEGORY_SLUGS, DEFAULT_ELAB_PRICE_CENTS, ELABORATIONS } from "@/shared/categories";
import { buildFileName, generateLabels, uniqueSlug } from "@/shared/i18n/labels";
import type { Lang, Term } from "@/shared/i18n/locales";

import { getLabelDictionary } from "./labelDictionary";
import { type Actor, AdminError, assertMeta, labelInput, loadRefs, type Meta, oid, slugTaken } from "./resources";
import { revalidateResourcePages, revalidateResources } from "./revalidate";

/** docs/14: elaborations are Paid by default at Rs 500 unless the category says otherwise. */
export { DEFAULT_ELAB_PRICE_CENTS };

const HTML_FORMATS = ["html-notes", "html-video"] as const;

async function elaborationsCategory() {
  const cat = await Category.findOne({ slug: ELABORATIONS }, { _id: 1, defaultPriceCents: 1 }).lean();
  if (!cat) throw new AdminError(500, "The Elaborations category is missing — run the elaborations migration");
  return { id: String(cat._id), defaultPriceCents: cat.defaultPriceCents ?? DEFAULT_ELAB_PRICE_CENTS };
}

/** Videos get their own slug ("…-video") so a subject/year can have both Notes and a Video. */
const slugBaseFor = (labelsSlug: string, format: ElabAdminFormat) => (format === "html-video" ? `${labelsSlug}-video` : labelsSlug);
const htmlFileName = (slug: string) => buildFileName(slug).replace(/\.pdf$/, ".html");

/** The free paper an elaboration explains must be a past/model/term… paper of the same subject + medium. */
async function checkRelatedPaper(paperId: string, subjectId: string, medium: Lang): Promise<Types.ObjectId> {
  const cats = await Category.find({ slug: trusted({ $in: [...ALWAYS_FREE_CATEGORY_SLUGS] }) }, { _id: 1 }).lean();
  const paper = await Resource.findOne(
    {
      _id: oid(paperId),
      subjectId: oid(subjectId),
      medium,
      categoryId: trusted({ $in: cats.map((c) => c._id) }),
      status: trusted({ $ne: "archived" as const }),
    },
    { _id: 1 },
  ).lean();
  if (!paper) throw new AdminError(400, "The related past paper must be a paper of the same subject and medium");
  return paper._id;
}

/** Past papers an elaboration can be linked to (the form's "Related past paper" dropdown). */
export async function relatedPaperOptions(q: { subjectId: string; medium: Lang; year?: number }) {
  await connectDb();
  const cats = await Category.find({ slug: trusted({ $in: [...ALWAYS_FREE_CATEGORY_SLUGS] }) }, { _id: 1 }).lean();
  const rows = await Resource.find(
    {
      subjectId: oid(q.subjectId),
      medium: q.medium,
      categoryId: trusted({ $in: cats.map((c) => c._id) }),
      status: trusted({ $ne: "archived" as const }),
      ...(q.year ? { year: q.year } : {}),
    },
    { title: 1, year: 1, part: 1, status: 1 },
  )
    .sort({ year: -1, part: 1 })
    .limit(80)
    .lean();
  return rows.map((r) => ({ id: String(r._id), title: r.title.en ?? "", year: r.year ?? null, status: r.status }));
}

const fileError = (err: unknown): never => {
  if (err instanceof ElabFileError) throw new AdminError(400, err.message);
  throw err;
};

// ── Create ──────────────────────────────────────────────────────────────────────────────────

export async function createElaboration(input: CreateElaborationInput, actor: Actor) {
  await connectDb();
  const cat = await elaborationsCategory();
  const meta: Meta = {
    medium: input.medium,
    level: input.level,
    subjectId: input.subjectId,
    categoryId: cat.id,
    year: input.year,
    grade: input.grade,
    term: input.term as Term | undefined,
    part: "full",
    isPaid: input.isPaid,
    priceCents: input.isPaid ? (input.priceCents ?? cat.defaultPriceCents) : undefined,
  };
  assertMeta(meta);
  const refs = await loadRefs(meta);
  const related = input.relatedPaperId ? await checkRelatedPaper(input.relatedPaperId, input.subjectId, input.medium) : undefined;
  const labels = generateLabels(labelInput(meta, refs), await getLabelDictionary());
  const slug = await uniqueSlug(slugBaseFor(labels.slug, input.format), (s) => slugTaken(s));
  const id = new Types.ObjectId();
  const video = input.format === "html-video";

  const stored: string[] = [];
  const cleanup = () => Promise.all(stored.map((k) => deleteObject("private", k).catch(() => undefined)));
  try {
    const html = await finaliseElabHtml(input.html, { resourceId: String(id), which: "index", needsAudio: video }).catch(fileError);
    stored.push(html.key);
    const mobile = input.mobileHtml
      ? await finaliseElabHtml(input.mobileHtml, { resourceId: String(id), which: "mobile", needsAudio: video }).catch(fileError)
      : undefined;
    if (mobile) stored.push(mobile.key);
    const audio = video && input.audio ? await finaliseElabAudio(input.audio, { resourceId: String(id) }).catch(fileError) : undefined;
    if (audio) stored.push(audio.key);
    const durationSec = audio ? (audio.durationSec ?? input.durationSecHint) : undefined;

    await Resource.create({
      _id: id,
      level: meta.level,
      subjectId: refs.subject._id,
      medium: meta.medium,
      categoryId: refs.category._id,
      ...(meta.year != null ? { year: meta.year } : {}),
      ...(meta.grade != null ? { grade: meta.grade } : {}),
      ...(meta.term != null ? { term: meta.term } : {}),
      part: "full",
      title: labels.title,
      ...(input.customTitle ? { customTitle: input.customTitle } : {}),
      slug,
      bucket: "private",
      r2Key: html.key,
      fileName: htmlFileName(slug),
      sizeBytes: html.size,
      mime: "text/html",
      sha256: html.sha256,
      format: input.format,
      ...(related ? { relatedPaperIds: [related] } : {}),
      ...(mobile ? { mobileKey: mobile.key, mobileBytes: mobile.size } : {}),
      ...(audio ? { audioKey: audio.key, audioMime: audio.mime, audioBytes: audio.size } : {}),
      ...(durationSec ? { durationSec } : {}),
      ...(input.questionCount ? { questionCount: input.questionCount } : {}),
      isPaid: meta.isPaid,
      ...(meta.isPaid ? { priceCents: meta.priceCents } : {}),
      watermark: meta.isPaid,
      status: input.status,
      ...(input.status === "published" ? { publishedAt: new Date() } : {}),
      createdBy: oid(actor.id),
    });
  } catch (err) {
    await cleanup();
    throw err;
  }

  const base = { actorId: actor.id, targetType: "resource", targetId: String(id), ipHash: actor.ipHash, ua: actor.ua };
  await audit({ ...base, action: "resource.create", after: { slug, format: input.format, title: labels.title.en, isPaid: meta.isPaid, priceCents: meta.priceCents, status: input.status } });
  if (input.status === "published") await audit({ ...base, action: "resource.publish" });
  revalidateResources(String(refs.subject._id));
  await revalidateResourcePages([{ id: String(id), slugs: [slug], after: { slug, medium: meta.medium, isPaid: meta.isPaid, status: input.status, elaboration: true } }]);
  return { id: String(id), slug };
}

// ── Update (metadata, paid/free, status, replace any one file) ──────────────────────────────

export async function updateElaboration(id: string, patch: UpdateElaborationInput, actor: Actor) {
  await connectDb();
  const cat = await elaborationsCategory();
  const doc = await Resource.findById(oid(id));
  if (!doc || String(doc.categoryId) !== cat.id || !(HTML_FORMATS as readonly string[]).includes(doc.format)) {
    throw new AdminError(404, "Elaboration not found");
  }
  const format = doc.format as ElabAdminFormat;
  const video = format === "html-video";
  if (!video && (patch.audio || patch.mobileHtml)) throw new AdminError(400, "Notes have no audio or mobile page");

  const before = {
    subjectId: String(doc.subjectId),
    slug: doc.slug,
    medium: doc.medium,
    isPaid: doc.isPaid,
    priceCents: doc.priceCents ?? undefined,
    status: doc.status,
    r2Key: doc.r2Key,
    mobileKey: doc.mobileKey ?? undefined,
    audioKey: doc.audioKey ?? undefined,
  };

  const isPaid = patch.isPaid ?? doc.isPaid;
  const meta: Meta = {
    medium: patch.medium ?? doc.medium,
    level: patch.level ?? doc.level,
    subjectId: patch.subjectId ?? String(doc.subjectId),
    categoryId: cat.id,
    year: patch.year === null ? undefined : (patch.year ?? doc.year ?? undefined),
    grade: patch.grade === null ? undefined : (patch.grade ?? doc.grade ?? undefined),
    term: (patch.term === null ? undefined : (patch.term ?? doc.term ?? undefined)) as Term | undefined,
    part: "full",
    isPaid,
    priceCents: isPaid ? (patch.priceCents ?? doc.priceCents ?? cat.defaultPriceCents) : undefined,
  };
  assertMeta(meta);
  const metaChanged =
    meta.medium !== doc.medium ||
    meta.level !== doc.level ||
    meta.subjectId !== String(doc.subjectId) ||
    (meta.year ?? null) !== (doc.year ?? null) ||
    (meta.grade ?? null) !== (doc.grade ?? null) ||
    (meta.term ?? null) !== (doc.term ?? null);

  if (metaChanged) {
    const refs = await loadRefs(meta);
    const labels = generateLabels(labelInput(meta, refs), await getLabelDictionary());
    const base = slugBaseFor(labels.slug, format);
    doc.set({ level: meta.level, medium: meta.medium, subjectId: refs.subject._id, year: meta.year, grade: meta.grade, term: meta.term, title: labels.title });
    if (doc.slug !== base && !new RegExp(`^${base}-\\d+$`).test(doc.slug)) {
      const previousBefore = [...(doc.previousSlugs ?? [])];
      const newSlug = await uniqueSlug(base, (s) => (previousBefore.includes(s) ? false : slugTaken(s, doc._id)));
      const keep = [...new Set(doc.publishedAt ? [...previousBefore, doc.slug] : previousBefore)].filter((s) => s !== newSlug);
      doc.set({ slug: newSlug, fileName: htmlFileName(newSlug), previousSlugs: keep.length ? keep : undefined });
    }
  }
  if (patch.relatedPaperId === null) doc.set("relatedPaperIds", undefined);
  else if (patch.relatedPaperId) doc.set("relatedPaperIds", [await checkRelatedPaper(patch.relatedPaperId, meta.subjectId, meta.medium)]);
  if (patch.customTitle === null) doc.set("customTitle", undefined);
  else if (patch.customTitle) doc.set("customTitle", patch.customTitle);
  if (patch.questionCount === null) doc.set("questionCount", undefined);
  else if (patch.questionCount) doc.set("questionCount", patch.questionCount);
  doc.set({ isPaid, priceCents: meta.priceCents, watermark: isPaid });
  if (patch.status) {
    doc.set("status", patch.status);
    if (patch.status === "published" && !doc.publishedAt) doc.set("publishedAt", new Date());
  }

  // ── Files: each one replaces independently; old objects are removed only after the save.
  const stored: string[] = [];
  const obsolete: string[] = [];
  try {
    if (patch.html) {
      const html = await finaliseElabHtml(patch.html, { resourceId: id, which: "index", needsAudio: video }).catch(fileError);
      stored.push(html.key);
      doc.set({ r2Key: html.key, sizeBytes: html.size, sha256: html.sha256 });
      if (before.r2Key !== html.key) obsolete.push(before.r2Key);
    }
    if (patch.mobileHtml) {
      const mobile = await finaliseElabHtml(patch.mobileHtml, { resourceId: id, which: "mobile", needsAudio: video }).catch(fileError);
      stored.push(mobile.key);
      doc.set({ mobileKey: mobile.key, mobileBytes: mobile.size });
      if (before.mobileKey && before.mobileKey !== mobile.key) obsolete.push(before.mobileKey);
    } else if (patch.mobileHtml === null && before.mobileKey) {
      doc.set({ mobileKey: undefined, mobileBytes: undefined });
      obsolete.push(before.mobileKey);
    }
    if (patch.audio) {
      const audio = await finaliseElabAudio(patch.audio, { resourceId: id }).catch(fileError);
      stored.push(audio.key);
      const durationSec = audio.durationSec ?? patch.durationSecHint;
      doc.set({ audioKey: audio.key, audioMime: audio.mime, audioBytes: audio.size, durationSec });
      if (before.audioKey && before.audioKey !== audio.key) obsolete.push(before.audioKey);
    }
    await doc.save();
  } catch (err) {
    await Promise.all(stored.filter((k) => !Object.values(before).includes(k)).map((k) => deleteObject("private", k).catch(() => undefined)));
    throw err;
  }
  await Promise.all(obsolete.map((k) => deleteObject("private", k).catch((e) => console.error("old elaboration object delete failed", e))));

  // ── Audit: one row per kind of change.
  const base = { actorId: actor.id, targetType: "resource", targetId: id, ipHash: actor.ipHash, ua: actor.ua };
  if (before.isPaid !== doc.isPaid) {
    await audit({ ...base, action: "resource.paid-toggle", before: { isPaid: before.isPaid, priceCents: before.priceCents }, after: { isPaid: doc.isPaid, priceCents: doc.priceCents ?? undefined } });
  } else if (before.priceCents !== (doc.priceCents ?? undefined)) {
    await audit({ ...base, action: "price.change", before: { priceCents: before.priceCents }, after: { priceCents: doc.priceCents ?? undefined } });
  }
  if (before.status !== doc.status) {
    const action = doc.status === "published" ? "resource.publish" : doc.status === "archived" ? "resource.archive" : "resource.unpublish";
    await audit({ ...base, action, before: { status: before.status }, after: { status: doc.status } });
  }
  const files = { html: patch.html ? doc.r2Key : undefined, mobile: patch.mobileHtml !== undefined ? (doc.mobileKey ?? null) : undefined, audio: patch.audio ? doc.audioKey : undefined };
  if (files.html || files.mobile !== undefined || files.audio) {
    await audit({ ...base, action: "resource.replace-file", before: { r2Key: before.r2Key, mobileKey: before.mobileKey, audioKey: before.audioKey }, after: files });
  }
  if (metaChanged || patch.customTitle !== undefined || patch.relatedPaperId !== undefined || patch.questionCount !== undefined) {
    await audit({ ...base, action: "resource.update", before: { slug: before.slug }, after: { slug: doc.slug, title: doc.title.en } });
  }

  revalidateResources(before.subjectId, String(doc.subjectId));
  await revalidateResourcePages([
    {
      id,
      slugs: [before.slug, doc.slug, ...(doc.previousSlugs ?? [])],
      before: { slug: before.slug, medium: before.medium, isPaid: before.isPaid, status: before.status, elaboration: true },
      after: { slug: doc.slug, medium: doc.medium, isPaid: doc.isPaid, status: doc.status, elaboration: true },
    },
  ]);
  return { id, slug: doc.slug, isPaid: doc.isPaid, priceCents: doc.priceCents ?? null, status: doc.status };
}
