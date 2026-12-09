import "server-only";

import { Types } from "mongoose";
import { z } from "zod";

import { connectDb } from "@/lib/db/connect";
import { AuditLog, Category, Resource, Source, Subject } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ALWAYS_FREE_MESSAGE, ELABORATIONS, isAlwaysFreeCategory, isElaborations } from "@/shared/categories";
import { buildFileName, generateLabels, type LabelDictionary, type LabelInput, slugBase, uniqueSlug } from "@/shared/i18n/labels";
import type { L3, Lang, Level, Part, Term } from "@/shared/i18n/locales";
import type { BucketKind } from "@/lib/r2/client";
import { finaliseUpload, UploadError } from "@/lib/r2/finalise";
import { freeKey, originalKey, paidKey, resourceFolders, thumbKey } from "@/lib/r2/keys";
import { brandMeta, publishFreePdf, type PublishedFree } from "@/lib/pdf/publishFree";
import { copyObject, deleteKeys, deleteObject, listKeys } from "@/lib/r2/objects";
import { audit } from "@/lib/security/audit";
import {
  type BulkCreateInput,
  type CreateResourceInput,
  refineResourceMeta,
  type ThumbnailInput,
  type UpdateResourceInput,
} from "@/lib/validation/admin.schema";

import { getLabelDictionary } from "./labelDictionary";
import { revalidateResourcePages, revalidateResources } from "./revalidate";

/** An error whose message is safe to show the admin (status → HTTP status). */

/** docs/19 T5: free PDFs above this are queued for `pdf:compress --pending --apply` (GitHub Actions). */
const COMPRESS_OVER_BYTES = 8 * 1024 * 1024;
/** Compression + page-image state of a file that has just been replaced. */
const NO_COMPRESSION_STATE = {
  compressStatus: undefined,
  compressDpi: undefined,
  compressedAt: undefined,
  previewPrefix: undefined,
  previewPages: undefined,
  previewHeights: undefined,
} as const;

export class AdminError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

export type Actor = { id: string; ipHash?: string; ua?: string | null };

export type Meta = {
  medium: Lang;
  level: Level;
  subjectId: string;
  categoryId: string;
  sourceId?: string;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  isPaid: boolean;
  priceCents?: number;
};

type Names = { ta?: string | null; en?: string | null; si?: string | null };
const l3 = (v: Names | null | undefined): L3 => ({ ta: v?.ta ?? "", en: v?.en ?? "", si: v?.si ?? "" });

export const oid = (id: string) => new Types.ObjectId(id);

// ── References & labels ─────────────────────────────────────────────────────────────────────

export type Refs = {
  subject: { _id: Types.ObjectId; slug: string; level: Level; names: L3; mediums: Lang[]; streams: string[] };
  category: { _id: Types.ObjectId; slug: string; singular: L3; levels: Level[]; subjectIds: string[] };
  source?: { _id: Types.ObjectId; slug: string; type: string; names: L3 };
};

/** Load and cross-check subject / category / source for a resource (no free-text references). */
export async function loadRefs(meta: Meta): Promise<Refs> {
  const [subject, category, source] = await Promise.all([
    Subject.findById(oid(meta.subjectId), { slug: 1, level: 1, names: 1, mediums: 1, streams: 1 }).lean(),
    Category.findById(oid(meta.categoryId), { slug: 1, singular: 1, levels: 1, subjectIds: 1 }).lean(),
    meta.sourceId ? Source.findById(oid(meta.sourceId), { slug: 1, type: 1, names: 1 }).lean() : Promise.resolve(null),
  ]);
  if (!subject) throw new AdminError(400, "Unknown subject");
  if (subject.level !== meta.level) throw new AdminError(400, "Subject is not in this level");
  if (!subject.mediums.includes(meta.medium)) throw new AdminError(400, "Subject is not taught in this medium");
  if (!category) throw new AdminError(400, "Unknown category");
  if (!category.levels.includes(meta.level)) throw new AdminError(400, "Category is not used at this level");
  const allowed = category.subjectIds.map(String);
  if (allowed.length > 0 && !allowed.includes(String(subject._id))) throw new AdminError(400, "Category is not allowed for this subject");
  if (meta.sourceId && !source) throw new AdminError(400, "Unknown source");
  if (meta.isPaid && isAlwaysFreeCategory(category.slug)) throw new AdminError(400, ALWAYS_FREE_MESSAGE);

  return {
    subject: { _id: subject._id, slug: subject.slug, level: subject.level, names: l3(subject.names), mediums: subject.mediums, streams: subject.streams },
    category: { _id: category._id, slug: category.slug, singular: l3(category.singular), levels: category.levels, subjectIds: allowed },
    source: source ? { _id: source._id, slug: source.slug, type: source.type, names: l3(source.names) } : undefined,
  };
}

export function labelInput(meta: Meta, refs: Refs): LabelInput {
  return {
    level: meta.level,
    subject: { ...refs.subject.names, slug: refs.subject.slug },
    category: { singular: refs.category.singular, slug: refs.category.slug },
    year: meta.year,
    grade: meta.grade,
    term: meta.term,
    source: refs.source && { ...refs.source.names, slug: refs.source.slug, isDoe: refs.source.type === "doe" },
    part: meta.part,
    medium: meta.medium,
  };
}

/** Where a file must live: paid or elaboration → private paid/{id}/…, free → public free/{level}/{subject}/… */
function locationFor(meta: Meta, refs: Refs, id: string, sha256: string): { bucket: BucketKind; key: string } {
  const subjectSlug = refs.subject.slug;
  if (meta.isPaid || isElaborations(refs.category.slug)) return { bucket: "private", key: paidKey(id, sha256) };
  return {
    bucket: "public",
    key: freeKey({
      level: meta.level,
      subjectSlug,
      medium: meta.medium,
      year: meta.year,
      grade: meta.grade,
      sha256,
      part: meta.part,
    }),
  };
}

export const assertMeta = (meta: Meta) => {
  const issues: string[] = [];
  refineResourceMeta(meta, { addIssue: (i: { message?: string }) => issues.push(i.message ?? "invalid") } as unknown as z.RefinementCtx);
  if (issues.length) throw new AdminError(400, issues.join("; "));
};

const uploadMessage = (err: UploadError) =>
  ({
    "bad-key": "Upload key is invalid",
    missing: "The uploaded file was not found (it may have expired) — upload it again",
    "size-mismatch": "The uploaded file size does not match",
    "bad-signature": "That file is not a PDF",
    "hash-mismatch": "The uploaded file does not match its checksum — upload it again",
  })[err.reason];

/** A slug is taken if any other resource uses it now or used it before (old URLs redirect). */
export const slugTaken = async (slug: string, exceptId?: Types.ObjectId) =>
  Boolean(
    await Resource.exists({
      $or: [{ slug }, { previousSlugs: slug }],
      ...(exceptId ? { _id: trusted({ $ne: exceptId }) } : {}),
    }),
  );

/** An elaboration explains the free paper of the same subject / medium / year (part "full"). */
async function matchingPastPaper(meta: Meta): Promise<Types.ObjectId[]> {
  if (meta.year == null) return [];
  const cats = await Category.find({ slug: trusted({ $in: ["past-papers", "term-papers"] }) }, { _id: 1 }).lean();
  const paper = await Resource.findOne(
    {
      subjectId: oid(meta.subjectId),
      medium: meta.medium,
      year: meta.year,
      ...(meta.grade != null ? { grade: meta.grade } : {}),
      ...(meta.term != null ? { term: meta.term } : {}),
      part: "full",
      isPaid: false,
      categoryId: trusted({ $in: cats.map((c) => c._id) }),
      status: trusted({ $ne: "archived" as const }),
    },
    { _id: 1 },
  ).lean();
  return paper ? [paper._id] : [];
}

// ── Queries ─────────────────────────────────────────────────────────────────────────────────

/** Existing resources with the same file in the same medium (duplicate-upload warning). */
export async function findDuplicates(sha256: string, medium: Lang) {
  await connectDb();
  const hash = sha256.toLowerCase();
  const rows = await Resource.find({ $or: [{ sha256: hash }, { originalSha256: hash }], medium }, { title: 1, status: 1, slug: 1 }).limit(10).lean();
  return rows.map((r) => ({ id: String(r._id), title: r.title.en ?? r.slug, status: r.status }));
}

// ── Create ──────────────────────────────────────────────────────────────────────────────────

async function createOne(
  meta: Meta & { syllabus?: "old" | "new"; watermark: boolean; maxDownloadsPerPurchase: number; customTitle?: L3 },
  upload: { tmpKey: string; size: number; sha256: string },
  status: "draft" | "published",
  actor: Actor,
  dict: LabelDictionary,
) {
  assertMeta(meta);
  const refs = await loadRefs(meta);
  const labels = generateLabels(labelInput(meta, refs), dict);
  const slug = await uniqueSlug(labels.slug, (s) => slugTaken(s));
  const id = new Types.ObjectId();
  const target = locationFor(meta, refs, String(id), upload.sha256);
  const elab = isElaborations(refs.category.slug);
  /** Page images for the Library reader: paid items and every PDF elaboration (free ones too). */
  const needsPages = meta.isPaid || elab;
  const relatedPaperIds = elab ? await matchingPastPaper(meta) : [];

  let file: { size: number; pages?: number };
  /** Free PDFs (docs/18 S2): the upload lands in originals/ (private), the branded copy is served. */
  const free = target.bucket === "public";
  const landing = free ? { bucket: "private" as const, key: originalKey(String(id), upload.sha256) } : target;
  try {
    file = await finaliseUpload({
      tmpKey: upload.tmpKey,
      expectedSize: upload.size,
      expectedSha256: upload.sha256,
      mime: "application/pdf",
      target: landing,
    });
  } catch (err) {
    if (err instanceof UploadError) throw new AdminError(400, uploadMessage(err));
    throw err;
  }
  let branded: PublishedFree | undefined;
  if (free) {
    branded = await publishFreePdf({
      id: String(id),
      source: landing,
      keyFor: (sha) => locationFor(meta, refs, String(id), sha).key,
      medium: meta.medium,
      slug,
      meta: brandMeta({ title: labels.title, medium: meta.medium, subject: refs.subject.names, year: meta.year, part: meta.part }),
    });
    target.key = branded.key;
  }

  const actualStatus = needsPages && status === "published" ? "draft" : status;
  try {
    await Resource.create({
      _id: id,
      level: meta.level,
      subjectId: refs.subject._id,
      medium: meta.medium,
      categoryId: refs.category._id,
      ...(refs.source ? { sourceId: refs.source._id } : {}),
      ...(meta.year != null ? { year: meta.year } : {}),
      ...(meta.grade != null ? { grade: meta.grade } : {}),
      ...(meta.term != null ? { term: meta.term } : {}),
      part: meta.part,
      ...(meta.syllabus ? { syllabus: meta.syllabus } : {}),
      title: labels.title,
      ...(meta.customTitle ? { customTitle: meta.customTitle } : {}),
      slug,
      bucket: target.bucket,
      r2Key: target.key,
      fileName: buildFileName(slug),
      sizeBytes: branded?.size ?? file.size,
      mime: "application/pdf",
      sha256: branded?.sha256 ?? upload.sha256.toLowerCase(),
      ...(branded
        ? {
            originalKey: branded.originalKey,
            originalSha256: branded.originalSha256,
            brandStatus: branded.brandStatus,
            brandedAt: new Date(),
            // docs/19 T5: big free PDFs are compressed (and every free PDF gets page images) by `pdf:compress --pending`.
            ...(branded.size > COMPRESS_OVER_BYTES ? { needsCompression: true } : {}),
          }
        : {}),
      ...(file.pages ? { pages: file.pages } : {}),
      ...(needsPages
        ? { pagesPrefix: `pages/${String(id)}/${upload.sha256.slice(0, 8)}/`, pagesReady: false, pageWidths: [800, 1400] }
        : {}),
      isPaid: meta.isPaid,
      ...(meta.isPaid ? { priceCents: meta.priceCents } : {}),
      watermark: meta.isPaid ? meta.watermark : false,
      maxDownloadsPerPurchase: meta.maxDownloadsPerPurchase,
      ...(elab ? { format: "pdf", ...(relatedPaperIds.length ? { relatedPaperIds } : {}) } : {}),
      status: actualStatus,
      ...(actualStatus === "published" ? { publishedAt: new Date() } : {}),
      createdBy: oid(actor.id),
    });
  } catch (err) {
    await deleteObject(target.bucket, target.key).catch(() => undefined); // don't leave orphans
    if (free) await deleteObject("private", landing.key).catch(() => undefined);
    throw err;
  }

  const after = { slug, title: labels.title.en, isPaid: meta.isPaid, priceCents: meta.priceCents, status: actualStatus, bucket: target.bucket };
  await audit({ actorId: actor.id, action: "resource.create", targetType: "resource", targetId: String(id), after, ipHash: actor.ipHash, ua: actor.ua });
  if (actualStatus === "published") {
    await audit({ actorId: actor.id, action: "resource.publish", targetType: "resource", targetId: String(id), ipHash: actor.ipHash, ua: actor.ua });
  }
  return {
    id: String(id),
    slug,
    title: labels.title,
    ...(branded?.warning ? { warning: branded.warning } : {}),
    subjectId: String(refs.subject._id),
    page: { id: String(id), slugs: [slug], after: { slug, medium: meta.medium, isPaid: meta.isPaid, status: actualStatus, elaboration: elab } },
  };
}

export async function createResource(input: CreateResourceInput, actor: Actor) {
  await connectDb();
  const dict = await getLabelDictionary();
  const { upload, status, ...meta } = input;
  const { page, ...created } = await createOne(meta, upload, status, actor, dict);
  revalidateResources(created.subjectId);
  await revalidateResourcePages([page]);
  return created;
}

/** Create many resources sharing metadata; each row succeeds or fails on its own. */
export async function bulkCreateResources(input: BulkCreateInput, actor: Actor) {
  await connectDb();
  const dict = await getLabelDictionary();
  const created: { index: number; id: string; title: string; warning?: string }[] = [];
  const pages: Parameters<typeof revalidateResourcePages>[0] = [];
  const failed: { index: number; error: string }[] = [];
  const { status, ...shared } = input.shared;

  for (const [index, row] of input.rows.entries()) {
    try {
      const r = await createOne(
        { ...shared, ...row, watermark: shared.isPaid, maxDownloadsPerPurchase: 5 },
        row.upload,
        status,
        actor,
        dict,
      );
      created.push({ index, id: r.id, title: r.title.en, ...(r.warning ? { warning: r.warning } : {}) });
      pages.push(r.page);
    } catch (err) {
      failed.push({ index, error: err instanceof AdminError ? err.message : "Could not create this file" });
      if (!(err instanceof AdminError)) console.error("bulk create row failed", err instanceof Error ? err.message : err);
    }
  }
  if (created.length > 0) {
    revalidateResources(input.shared.subjectId);
    await revalidateResourcePages(pages);
  }
  return { created, failed };
}

// ── Update (metadata, file replace, free ↔ paid move, status) ──────────────────────────────

/** Comparable view of the editable metadata (paid/price/status/file are audited separately). */
function metaSnapshot(doc: {
  medium: string;
  level: string;
  subjectId: unknown;
  categoryId: unknown;
  sourceId?: unknown;
  year?: number | null;
  grade?: number | null;
  term?: number | null;
  part: string;
  syllabus?: string | null;
  customTitle?: { en?: string | null; si?: string | null; ta?: string | null } | null;
  maxDownloadsPerPurchase: number;
  watermark: boolean;
}) {
  const ct = doc.customTitle;
  return {
    medium: doc.medium,
    level: doc.level,
    subjectId: String(doc.subjectId),
    categoryId: String(doc.categoryId),
    sourceId: doc.sourceId ? String(doc.sourceId) : "",
    year: doc.year ?? null,
    grade: doc.grade ?? null,
    term: doc.term ?? null,
    part: doc.part,
    syllabus: doc.syllabus ?? "",
    customTitle: ct?.en ? `${ct.en}|${ct.si}|${ct.ta}` : "",
    maxDownloadsPerPurchase: doc.maxDownloadsPerPurchase,
    watermark: doc.watermark,
  };
}

export async function updateResource(id: string, patch: UpdateResourceInput, actor: Actor) {
  await connectDb();
  const doc = await Resource.findById(oid(id));
  if (!doc) throw new AdminError(404, "Resource not found");

  const metaBefore = metaSnapshot(doc);
  const before = {
    subjectId: String(doc.subjectId),
    medium: doc.medium,
    isPaid: doc.isPaid,
    priceCents: doc.priceCents ?? undefined,
    status: doc.status,
    bucket: doc.bucket,
    r2Key: doc.r2Key,
    title: doc.title.en,
    slug: doc.slug,
  };
  const previousBefore = [...(doc.previousSlugs ?? [])];

  const meta: Meta = {
    medium: patch.medium ?? doc.medium,
    level: patch.level ?? doc.level,
    subjectId: patch.subjectId ?? String(doc.subjectId),
    categoryId: patch.categoryId ?? String(doc.categoryId),
    sourceId: patch.sourceId ?? (doc.sourceId ? String(doc.sourceId) : undefined),
    year: patch.year ?? doc.year ?? undefined,
    grade: patch.grade ?? doc.grade ?? undefined,
    term: (patch.term ?? doc.term ?? undefined) as Term | undefined,
    part: patch.part ?? doc.part,
    isPaid: patch.isPaid ?? doc.isPaid,
    priceCents: patch.isPaid === false ? undefined : (patch.priceCents ?? doc.priceCents ?? undefined),
  };
  assertMeta(meta);
  const refs = await loadRefs(meta);
  const elab = isElaborations(refs.category.slug);
  const wasElab =
    String(doc.categoryId) === String(refs.category._id)
      ? elab
      : isElaborations((await Category.findById(doc.categoryId, { slug: 1 }).lean())?.slug ?? "");
  if (doc.format !== "pdf") throw new AdminError(400, "Edit HTML notes / videos in Admin → Elaborations");
  const needsPages = (meta.isPaid || elab) && doc.format === "pdf";
  const hadPages = before.isPaid || (elab && String(doc.categoryId) === String(refs.category._id));
  if (patch.status === "published" && needsPages && !doc.pagesReady && !patch.upload) {
    throw new AdminError(400, "Render the reader pages before publishing");
  }
  const dict = await getLabelDictionary();
  const labels = generateLabels(labelInput(meta, refs), dict);

  // ── File: replace with a new upload, or move if bucket/key must change (free ↔ paid etc.).
  const oldLocation = { bucket: doc.bucket as BucketKind, key: doc.r2Key };
  const originalBefore = doc.originalKey ?? undefined;
  let sha256 = doc.sha256;
  let newLocation = locationFor(meta, refs, id, sha256);
  let file: { size: number; pages?: number } | undefined;

  /** docs/18 S2: free PDFs are served branded; the untouched original stays private. */
  let branded: PublishedFree | undefined;
  /** Objects this edit created (deleted again if saving fails). */
  const created: { bucket: BucketKind; key: string }[] = [];
  const brandFrom = async (source: { bucket: BucketKind; key: string }) => {
    branded = await publishFreePdf({
      id,
      source,
      keyFor: (sha) => locationFor(meta, refs, id, sha).key,
      medium: meta.medium,
      slug: doc.slug,
      meta: brandMeta({ title: labels.title, medium: meta.medium, subject: refs.subject.names, year: meta.year, part: meta.part }),
    });
    sha256 = branded.sha256;
    newLocation = { bucket: "public", key: branded.key };
    if (branded.originalKey !== source.key) created.push({ bucket: "private", key: branded.originalKey });
  };

  if (patch.upload) {
    sha256 = patch.upload.sha256.toLowerCase();
    newLocation = locationFor(meta, refs, id, sha256);
    const free = newLocation.bucket === "public";
    const landing = free ? { bucket: "private" as const, key: originalKey(id, sha256) } : newLocation;
    try {
      file = await finaliseUpload({
        tmpKey: patch.upload.tmpKey,
        expectedSize: patch.upload.size,
        expectedSha256: sha256,
        mime: "application/pdf",
        target: landing,
      });
    } catch (err) {
      if (err instanceof UploadError) throw new AdminError(400, uploadMessage(err));
      throw err;
    }
    if (free) {
      created.push(landing);
      await brandFrom(landing);
    }
  } else if (newLocation.bucket !== oldLocation.bucket || newLocation.key !== oldLocation.key) {
    const original = doc.originalKey ? { bucket: "private" as const, key: doc.originalKey } : null;
    if (newLocation.bucket === "public") {
      // Re-brand from the untouched original (never stamp an already branded file twice).
      await brandFrom(original ?? oldLocation);
    } else {
      // Free → paid: the paid copy is the original upload, not the branded one.
      if (original && doc.originalSha256) {
        sha256 = doc.originalSha256;
        newLocation = locationFor(meta, refs, id, sha256);
      }
      await copyObject(original ?? oldLocation, newLocation, { contentType: doc.mime, cacheControl: "private, no-store" });
    }
  }
  const moved = newLocation.bucket !== oldLocation.bucket || newLocation.key !== oldLocation.key;

  doc.set({
    level: meta.level,
    medium: meta.medium,
    subjectId: refs.subject._id,
    categoryId: refs.category._id,
    sourceId: refs.source?._id,
    year: meta.year,
    grade: meta.grade,
    term: meta.term,
    part: meta.part,
    title: labels.title,
    isPaid: meta.isPaid,
    priceCents: meta.isPaid ? meta.priceCents : undefined,
    watermark: meta.isPaid ? (patch.watermark ?? (before.isPaid ? doc.watermark : true)) : false,
    bucket: newLocation.bucket,
    r2Key: newLocation.key,
    sha256,
  });
  if (!needsPages) {
    if (doc.format === "pdf") doc.set({ pagesPrefix: undefined, pageCount: undefined, pagesReady: false, pageWidths: [800, 1400] });
  } else if (patch.upload || !hadPages) {
    doc.set({
      pagesPrefix: `pages/${id}/${sha256.slice(0, 8)}/`,
      pageCount: undefined,
      pagesReady: false,
      pageWidths: [800, 1400],
    });
  }
  if (patch.syllabus !== undefined) doc.set("syllabus", patch.syllabus);
  if (patch.maxDownloadsPerPurchase !== undefined) doc.set("maxDownloadsPerPurchase", patch.maxDownloadsPerPurchase);
  if (patch.customTitle === null) doc.set("customTitle", undefined);
  else if (patch.customTitle) doc.set("customTitle", patch.customTitle);
  if (file) {
    doc.set("sizeBytes", file.size);
    doc.set("pages", file.pages);
  }
  const hadPreviews = Boolean(doc.previewPrefix);
  if (branded) {
    doc.set({
      sizeBytes: branded.size,
      originalKey: branded.originalKey,
      originalSha256: branded.originalSha256,
      brandStatus: branded.brandStatus,
      brandedAt: new Date(),
      // docs/19 T5: a new file → compress again if big, render new page images (old ones are replaced then).
      ...NO_COMPRESSION_STATE,
      needsCompression: branded.size > COMPRESS_OVER_BYTES ? true : undefined,
    });
  } else if (newLocation.bucket === "private" && doc.originalKey) {
    doc.set({ originalKey: undefined, originalSha256: undefined, brandStatus: undefined, brandedAt: undefined, ...NO_COMPRESSION_STATE, needsCompression: undefined });
  }
  /** Free → paid: public page images of a now-paid file must go (deleted after the save below). */
  const dropPreviews = hadPreviews && newLocation.bucket === "private";
  if (patch.status) {
    doc.set("status", patch.status);
    if (patch.status === "published" && !doc.publishedAt) doc.set("publishedAt", new Date());
  }

  // ── Slug (docs/09 §B2): follows the metadata; once a resource has been public, the old slug is
  // kept in previousSlugs and its URL 308-redirects. A draft that was never published just moves.
  if (slugBase(doc.slug) !== labels.slug) {
    const newSlug = await uniqueSlug(labels.slug, (s) => (previousBefore.includes(s) ? Promise.resolve(false) : slugTaken(s, doc._id)));
    const keep = doc.publishedAt ? [...previousBefore, doc.slug] : previousBefore;
    const previous = [...new Set(keep)].filter((s) => s !== newSlug);
    doc.set("slug", newSlug);
    doc.set("fileName", buildFileName(newSlug));
    doc.set("previousSlugs", previous.length > 0 ? previous : undefined);
  }

  try {
    await doc.save();
  } catch (err) {
    if (moved) await deleteObject(newLocation.bucket, newLocation.key).catch(() => undefined);
    await Promise.all(created.map((o) => deleteObject(o.bucket, o.key).catch(() => undefined)));
    throw err;
  }
  if (moved) await deleteObject(oldLocation.bucket, oldLocation.key).catch((e) => console.error("old object delete failed", e));
  if (moved && doc.bucket === "private" && originalBefore) {
    await deleteObject("private", originalBefore).catch((e) => console.error("old original delete failed", e));
  } else if (originalBefore && doc.originalKey && originalBefore !== doc.originalKey) {
    await deleteObject("private", originalBefore).catch((e) => console.error("old original delete failed", e));
  }

  // ── Audit: one row per kind of change.
  const after = {
    subjectId: String(doc.subjectId),
    medium: doc.medium,
    isPaid: doc.isPaid,
    priceCents: doc.priceCents ?? undefined,
    status: doc.status,
    bucket: doc.bucket,
    r2Key: doc.r2Key,
    title: doc.title.en,
  };
  const base = { actorId: actor.id, targetType: "resource", targetId: id, ipHash: actor.ipHash, ua: actor.ua };
  if (before.isPaid !== after.isPaid) {
    await audit({ ...base, action: "resource.paid-toggle", before: { isPaid: before.isPaid, bucket: before.bucket }, after: { isPaid: after.isPaid, bucket: after.bucket, priceCents: after.priceCents } });
  } else if (before.priceCents !== after.priceCents) {
    await audit({ ...base, action: "price.change", before: { priceCents: before.priceCents }, after: { priceCents: after.priceCents } });
  }
  if (before.status !== after.status) {
    const action = after.status === "published" ? "resource.publish" : after.status === "archived" ? "resource.archive" : "resource.unpublish";
    await audit({ ...base, action, before: { status: before.status }, after: { status: after.status } });
  }
  if (dropPreviews) {
    const keys = await listKeys("public", resourceFolders(id).previews).catch(() => []);
    if (keys.length) await deleteKeys("public", keys).catch((err) => console.error("preview cleanup failed", err instanceof Error ? err.message : err));
  }
  if (patch.upload) await audit({ ...base, action: "resource.replace-file", before: { r2Key: before.r2Key }, after: { r2Key: after.r2Key, brandStatus: doc.brandStatus } });
  if (before.slug !== doc.slug) await audit({ ...base, action: "resource.slug-change", before: { slug: before.slug }, after: { slug: doc.slug } });
  // Metadata edits: only when a value really changed (forms send every field).
  const metaAfter = metaSnapshot(doc);
  const changed = (Object.keys(metaAfter) as (keyof typeof metaAfter)[]).filter(
    // watermark follows the paid flag on a toggle; that's already audited as resource.paid-toggle
    (k) => metaBefore[k] !== metaAfter[k] && !(k === "watermark" && before.isPaid !== after.isPaid),
  );
  if (changed.length > 0) {
    await audit({
      ...base,
      action: "resource.update",
      before: Object.fromEntries(changed.map((k) => [k, metaBefore[k]])),
      after: { ...Object.fromEntries(changed.map((k) => [k, metaAfter[k]])), title: after.title },
    });
  }

  revalidateResources(before.subjectId, after.subjectId);
  await revalidateResourcePages([
    {
      id,
      slugs: [before.slug, doc.slug, ...previousBefore],
      before: { slug: before.slug, medium: before.medium, isPaid: before.isPaid, status: before.status, elaboration: wasElab },
      after: { slug: doc.slug, medium: doc.medium, isPaid: doc.isPaid, status: doc.status, elaboration: elab },
    },
  ]);
  return {
    id,
    slug: doc.slug,
    title: doc.title,
    status: doc.status,
    isPaid: doc.isPaid,
    bucket: doc.bucket,
    ...((branded as PublishedFree | undefined)?.warning ? { warning: (branded as PublishedFree | undefined)?.warning } : {}),
  };
}

// ── Bulk actions ────────────────────────────────────────────────────────────────────────────

export async function bulkResourceAction(
  input: { ids: string[]; action: "publish" | "unpublish" | "archive" | "setPrice" | "makeFree" | "makePaid"; priceCents?: number },
  actor: Actor,
) {
  await connectDb();
  const ids = [...new Set(input.ids)].map(oid);
  const docs = await Resource.find(
    { _id: trusted({ $in: ids }) },
    { subjectId: 1, categoryId: 1, status: 1, isPaid: 1, pagesReady: 1, priceCents: 1, slug: 1, medium: 1, format: 1 },
  ).lean();
  const elabCat = await Category.findOne({ slug: ELABORATIONS }, { _id: 1, defaultPriceCents: 1 }).lean();
  const isElab = (d: { categoryId: unknown }) => elabCat != null && String(d.categoryId) === String(elabCat._id);
  if (input.action === "publish") {
    const blocked = docs.find((doc) => (doc.isPaid || isElab(doc)) && (doc.format ?? "pdf") === "pdf" && !doc.pagesReady);
    if (blocked) throw new AdminError(400, `Render the reader pages before publishing resource ${String(blocked._id)}`);
  }
  // docs/13 B2: the Free / Paid bulk toggle is for elaborations only (always private: no file move).
  if (input.action === "makeFree" || input.action === "makePaid") {
    const other = docs.find((d) => !isElab(d));
    if (other) throw new AdminError(400, `Make free / paid in bulk is only for elaborations (${String(other._id)} is not one)`);
  }
  const makePaidPrice = input.priceCents ?? elabCat?.defaultPriceCents ?? undefined;
  if (input.action === "makePaid" && makePaidPrice == null) throw new AdminError(400, "Price required");
  const pages: Parameters<typeof revalidateResourcePages>[0] = [];
  let changed = 0;
  const audits: Record<string, unknown>[] = [];
  const at = new Date();

  for (const d of docs) {
    const base = { actorId: oid(actor.id), targetType: "resource", targetId: String(d._id), ip: actor.ipHash, ua: actor.ua ?? undefined, at };
    if (input.action === "makeFree" || input.action === "makePaid") {
      const isPaid = input.action === "makePaid";
      if (d.isPaid === isPaid) continue;
      await Resource.updateOne(
        { _id: d._id },
        isPaid ? { $set: { isPaid: true, priceCents: makePaidPrice, watermark: true } } : { $set: { isPaid: false, watermark: false }, $unset: { priceCents: 1 } },
      );
      audits.push({ ...base, action: "resource.paid-toggle", before: { isPaid: d.isPaid, priceCents: d.priceCents }, after: { isPaid, ...(isPaid ? { priceCents: makePaidPrice } : {}) } });
      pages.push({ id: String(d._id), slugs: [d.slug], before: { ...d, status: d.status, elaboration: true }, after: { ...d, isPaid, status: d.status, elaboration: true } });
    } else if (input.action === "setPrice") {
      if (!d.isPaid || d.priceCents === input.priceCents) continue;
      await Resource.updateOne({ _id: d._id }, { $set: { priceCents: input.priceCents } });
      audits.push({ ...base, action: "price.change", before: { priceCents: d.priceCents }, after: { priceCents: input.priceCents } });
      pages.push({ id: String(d._id), slugs: [d.slug], before: { ...d, status: d.status, elaboration: isElab(d) }, after: { ...d, status: d.status, elaboration: isElab(d) } });
    } else {
      const status = input.action === "publish" ? "published" : input.action === "archive" ? "archived" : "draft";
      if (d.status === status) continue;
      await Resource.updateOne(
        { _id: d._id },
        { $set: { status, ...(status === "published" ? { publishedAt: at } : {}) } },
      );
      audits.push({ ...base, action: `resource.${input.action}`, before: { status: d.status }, after: { status } });
      pages.push({ id: String(d._id), slugs: [d.slug], before: { ...d, status: d.status, elaboration: isElab(d) }, after: { ...d, status, elaboration: isElab(d) } });
    }
    changed++;
  }
  if (audits.length) await AuditLog.insertMany(audits);
  revalidateResources(...docs.map((d) => String(d.subjectId)));
  await revalidateResourcePages(pages);
  return { matched: docs.length, changed };
}

// ── Title regeneration (dictionary / subject / category / source edits) ────────────────────

/** Rebuild generated titles for resources matching `filter` (custom titles are left alone). */
export async function regenerateTitles(filter: Record<string, unknown>): Promise<{ matched: number; changed: number; subjectIds: string[] }> {
  await connectDb();
  const docs = await Resource.find(filter, {
    level: 1, medium: 1, subjectId: 1, categoryId: 1, sourceId: 1, year: 1, grade: 1, term: 1, part: 1, title: 1, isPaid: 1,
  }).lean();
  if (docs.length === 0) return { matched: 0, changed: 0, subjectIds: [] };

  const dict = await getLabelDictionary();
  const [subjects, categories, sources] = await Promise.all([
    Subject.find({}, { slug: 1, names: 1 }).lean(),
    Category.find({}, { slug: 1, singular: 1 }).lean(),
    Source.find({}, { slug: 1, names: 1, type: 1 }).lean(),
  ]);
  const subj = new Map(subjects.map((s) => [String(s._id), s]));
  const cat = new Map(categories.map((c) => [String(c._id), c]));
  const src = new Map(sources.map((s) => [String(s._id), s]));

  const ops: { updateOne: { filter: { _id: Types.ObjectId }; update: { $set: { title: L3 } } } }[] = [];
  const touched = new Set<string>();
  for (const d of docs) {
    const s = subj.get(String(d.subjectId));
    const c = cat.get(String(d.categoryId));
    if (!s || !c) continue;
    const so = d.sourceId ? src.get(String(d.sourceId)) : undefined;
    const { title } = generateLabels(
      {
        level: d.level,
        subject: { ...l3(s.names), slug: s.slug },
        category: { singular: l3(c.singular), slug: c.slug },
        year: d.year ?? undefined,
        grade: d.grade ?? undefined,
        term: (d.term ?? undefined) as Term | undefined,
        source: so && { ...l3(so.names), slug: so.slug, isDoe: so.type === "doe" },
        part: d.part,
        medium: d.medium,
      },
      dict,
    );
    const current = l3(d.title);
    if (current.en !== title.en || current.si !== title.si || current.ta !== title.ta) {
      ops.push({ updateOne: { filter: { _id: d._id }, update: { $set: { title } } } });
      touched.add(String(d.subjectId));
    }
  }
  if (ops.length) await Resource.bulkWrite(ops);
  return { matched: docs.length, changed: ops.length, subjectIds: [...touched] };
}

// ── Page-1 thumbnail (docs/09 §B4) ──────────────────────────────────────────────────────────

/**
 * The admin browser renders page 1 with pdf.js and uploads a ~600px WebP to uploads/tmp/; here
 * it is checked (size, WebP signature, sha256) and moved to the public bucket
 * thumbs/{id}-{sha8}.webp. No server-side rendering.
 */
export async function setResourceThumbnail(id: string, input: ThumbnailInput, actor: Actor) {
  await connectDb();
  const doc = await Resource.findById(oid(id), { thumbKey: 1, slug: 1, medium: 1, isPaid: 1, status: 1, subjectId: 1 });
  if (!doc) throw new AdminError(404, "Resource not found");

  const key = thumbKey(id, input.upload.sha256.toLowerCase());
  try {
    await finaliseUpload({
      tmpKey: input.upload.tmpKey,
      expectedSize: input.upload.size,
      expectedSha256: input.upload.sha256,
      mime: "image/webp",
      target: { bucket: "public", key },
    });
  } catch (err) {
    if (err instanceof UploadError) throw new AdminError(400, uploadMessage(err));
    throw err;
  }

  const old = doc.thumbKey;
  doc.set({ thumbKey: key, thumbWidth: input.width, thumbHeight: input.height });
  await doc.save();
  if (old && old !== key) await deleteObject("public", old).catch(() => undefined);

  await audit({ actorId: actor.id, action: "resource.thumbnail", targetType: "resource", targetId: id, before: { thumbKey: old }, after: { thumbKey: key }, ipHash: actor.ipHash, ua: actor.ua });
  const state = { slug: doc.slug, medium: doc.medium, isPaid: doc.isPaid, status: doc.status };
  await revalidateResourcePages([{ id, slugs: [doc.slug], before: state, after: state }]);
  return { thumbKey: key };
}
