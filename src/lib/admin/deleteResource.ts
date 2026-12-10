import "server-only";

import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Entitlement, Order, ReadingProgress, Resource, ResourceTombstone, SavedItem } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import type { BucketKind } from "@/lib/r2/client";
import { resourceFolders } from "@/lib/r2/keys";
import { deleteKeys, listKeys } from "@/lib/r2/objects";
import { audit } from "@/lib/security/audit";
import { resetGoneSlugs } from "@/lib/seo/gone";
import { bundlesContaining, forgetBundles } from "@/lib/zip/bundles";
import type { Lang, OrderStatus } from "@/shared/i18n/locales";

import { revalidateResourcePages, revalidateResources } from "./revalidate";
import { AdminError, oid, type Actor } from "./resources";

/**
 * Hard delete of a resource (docs/18 S1): database record + every R2 object that belongs to it.
 *
 *  1. Refuse while something depends on it: elaborations that explain it (relatedPaperIds), a PAID
 *     or PENDING order, or an ACTIVE entitlement (docs/19 T4: unpublish instead, or refund + revoke
 *     first). Refunded / cancelled orders keep their title snapshot and stay for the books.
 *  2. Mark it archived + "delete in progress" first: it leaves the site (410) at once, and a crash
 *     half-way leaves a visible, retryable record — never silent orphans.
 *  3. Delete its objects: the file, thumbnail, cover, rendered pages, elaboration folder,
 *     originals (S2), and cached ZIP bundles that contain it (+ their lock docs).
 *  4. Delete the record, its saved items / reading progress / download events; keep a tombstone so
 *     old URLs answer 410 Gone.
 *  5. Audit, revalidate caches + sitemap + search index, IndexNow ping for the removed URL.
 * Any storage failure → the record stays archived with `deleteError` (admin sees it, can retry).
 */

const IN_PROGRESS = "Delete started but did not finish — retry to complete it";

export type DeleteBlockers = {
  elaborations: { id: string; title: string }[];
  orders: number;
  entitlements: number;
};

export type DeletePlanItem = {
  id: string;
  title: string;
  slug: string;
  medium: Lang;
  year?: number;
  status: string;
  sizeBytes: number;
  removes: string[];
  blockers: DeleteBlockers;
  deleteError?: string;
};

export type DeleteOutcome =
  | { id: string; ok: true; title: string; objects: number }
  | { id: string; ok: false; title: string; error: string; blocked?: DeleteBlockers };

const DOC_FIELDS = {
  title: 1, slug: 1, previousSlugs: 1, medium: 1, year: 1, status: 1, sizeBytes: 1, bucket: 1, r2Key: 1, thumbKey: 1, coverKey: 1,
  pagesPrefix: 1, pageCount: 1, audioKey: 1, mobileKey: 1, subjectId: 1, isPaid: 1, format: 1, deleteError: 1,
} as const;

type Doc = NonNullable<Awaited<ReturnType<typeof loadDoc>>>;
const loadDoc = (id: string) => Resource.findById(oid(id), DOC_FIELDS).lean();

const isBlocked = (b: DeleteBlockers) => b.elaborations.length > 0 || b.orders > 0 || b.entitlements > 0;

export async function findBlockers(id: string): Promise<DeleteBlockers> {
  const _id = oid(id);
  const [elabs, orders, entitlements] = await Promise.all([
    Resource.find({ relatedPaperIds: _id }, { title: 1 }).limit(20).lean(),
    Order.countDocuments({ "items.resourceId": _id, status: trusted({ $in: ["PAID", "PENDING"] as OrderStatus[] }) }),
    Entitlement.countDocuments({ resourceId: _id, revoked: false }),
  ]);
  return { elaborations: elabs.map((e) => ({ id: String(e._id), title: e.title.en ?? "" })), orders, entitlements };
}

export function blockerMessage(title: string, b: DeleteBlockers): string {
  const parts: string[] = [];
  if (b.elaborations.length) parts.push(`linked elaborations (unlink first): ${b.elaborations.map((e) => e.title || e.id).join(", ")}`);
  if (b.orders) parts.push(`${b.orders} paid/pending order(s)`);
  if (b.entitlements) parts.push(`${b.entitlements} active student entitlement(s) — unpublish instead, or refund + revoke first`);
  return `Can't delete "${title}" — it is used by ${parts.join("; ")}.`;
}

/** Human-readable list of what will be removed (for the confirmation modal). */
type RemovalFields = Pick<Doc, "bucket" | "r2Key" | "thumbKey" | "coverKey" | "pagesPrefix" | "pageCount" | "format">;
function describeRemovals(d: RemovalFields, bundleCount: number): string[] {
  const out = [`Database record + ${d.bucket} file (${d.r2Key})`];
  if (d.thumbKey) out.push("Page-1 thumbnail");
  if (d.coverKey) out.push("Cover image");
  if (d.pagesPrefix) out.push(`Rendered reader pages${d.pageCount ? ` (${d.pageCount})` : ""}`);
  if (d.format !== "pdf") out.push("Elaboration HTML / audio folder");
  out.push("Original upload copy (if any)");
  if (bundleCount) out.push(`${bundleCount} cached ZIP bundle(s) that contain it`);
  out.push("Saved items + reading progress of students");
  out.push("Old URLs answer 410 Gone (search engines drop them)");
  return out;
}

/** What deleting these resources would do — nothing is changed. */
export async function planDeletion(ids: string[]): Promise<DeletePlanItem[]> {
  await connectDb();
  const docs = await Resource.find({ _id: trusted({ $in: [...new Set(ids)].map(oid) }) }, DOC_FIELDS).lean();
  return Promise.all(
    docs.map(async (d) => {
      const id = String(d._id);
      const [blockers, bundles] = await Promise.all([findBlockers(id), bundlesContaining(id).catch(() => [])]);
      return {
        id,
        title: d.title.en ?? d.slug,
        slug: d.slug,
        medium: d.medium,
        ...(d.year != null ? { year: d.year } : {}),
        status: d.status,
        sizeBytes: d.sizeBytes,
        removes: describeRemovals(d, bundles.length),
        blockers,
        ...(d.deleteError ? { deleteError: d.deleteError } : {}),
      };
    }),
  );
}

/** Every R2 key owned by the resource, per bucket (prefix folders are listed now). */
async function collectKeys(d: Doc, id: string): Promise<{ keys: Record<BucketKind, string[]>; bundleHashes: string[] }> {
  const keys: Record<BucketKind, string[]> = { public: [], private: [] };
  keys[d.bucket].push(d.r2Key);
  if (d.thumbKey) keys.public.push(d.thumbKey);
  if (d.coverKey) keys.public.push(d.coverKey);
  if (d.audioKey) keys.private.push(d.audioKey);
  if (d.mobileKey) keys.private.push(d.mobileKey);
  const folders = resourceFolders(id);
  const [pages, elab, originals, previews, bundles] = await Promise.all([
    listKeys("private", folders.pages),
    listKeys("private", folders.elab),
    listKeys("private", folders.originals),
    listKeys("public", folders.previews),
    bundlesContaining(id),
  ]);
  keys.private.push(...pages, ...elab, ...originals, ...bundles.map((b) => b.key));
  keys.public.push(...previews);
  return { keys, bundleHashes: bundles.map((b) => b.hash) };
}

async function deleteOne(id: string, actor: Actor): Promise<DeleteOutcome> {
  const d = await loadDoc(id);
  if (!d) throw new AdminError(404, "Resource not found");
  const title = d.title.en ?? d.slug;

  const blockers = await findBlockers(id);
  if (isBlocked(blockers)) return { id, ok: false, title, error: blockerMessage(title, blockers), blocked: blockers };

  const base = { actorId: actor.id, targetType: "resource", targetId: id, ipHash: actor.ipHash, ua: actor.ua };
  const page = (after: { status: string }) => ({
    id,
    slugs: [d.slug, ...(d.previousSlugs ?? [])],
    before: { slug: d.slug, medium: d.medium, isPaid: d.isPaid, status: d.status },
    after: { slug: d.slug, medium: d.medium, isPaid: d.isPaid, status: after.status },
  });

  // 2. Off the site now; visible + retryable if anything below fails.
  await Resource.updateOne({ _id: d._id }, { $set: { status: "archived", deleteError: IN_PROGRESS, deleteFailedAt: new Date() } });

  // 3. Storage.
  let objects = 0;
  try {
    const { keys, bundleHashes } = await collectKeys(d, id);
    await deleteKeys("public", keys.public);
    await deleteKeys("private", keys.private);
    await forgetBundles(bundleHashes);
    objects = new Set(keys.public).size + new Set(keys.private).size;
  } catch (err) {
    const error = `Storage delete failed: ${err instanceof Error ? err.message : "unknown error"}`.slice(0, 500);
    console.error("hard delete storage failed", { id, error });
    await Resource.updateOne({ _id: d._id }, { $set: { deleteError: error, deleteFailedAt: new Date() } });
    await audit({ ...base, action: "resource.delete-failed", before: { status: d.status }, after: { status: "archived", deleteError: error } });
    resetGoneSlugs();
    revalidateResources(String(d.subjectId));
    await revalidateResourcePages([page({ status: "archived" })]);
    return { id, ok: false, title, error };
  }

  // 4. Database.
  await ResourceTombstone.updateOne(
    { resourceId: d._id },
    {
      $set: {
        slug: d.slug,
        ...(d.previousSlugs?.length ? { previousSlugs: d.previousSlugs } : {}),
        medium: d.medium,
        title,
        deletedAt: new Date(),
        ...(actor.id ? { deletedBy: oid(actor.id) } : {}),
      },
    },
    { upsert: true },
  );
  await Promise.all([
    Resource.deleteOne({ _id: d._id }),
    SavedItem.deleteMany({ resourceId: d._id }),
    ReadingProgress.deleteMany({ resourceId: d._id }),
    DownloadEvent.deleteMany({ resourceId: d._id }),
    Entitlement.deleteMany({ resourceId: d._id, revoked: true }), // only revoked ones can be left (step 1)
  ]);

  // 5. Audit + caches + IndexNow.
  await audit({
    ...base,
    action: "resource.delete",
    before: { slug: d.slug, title, medium: d.medium, year: d.year, status: d.status, bucket: d.bucket, r2Key: d.r2Key, sizeBytes: d.sizeBytes },
    after: { deleted: true, objects },
  });
  resetGoneSlugs();
  revalidateResources(String(d.subjectId));
  await revalidateResourcePages([page({ status: "archived" })]);
  return { id, ok: true, title, objects };
}

/** Hard delete one resource. Blocked → 409 with the reason. */
export async function hardDeleteResource(id: string, actor: Actor): Promise<DeleteOutcome> {
  await connectDb();
  const out = await deleteOne(id, actor);
  if (!out.ok && out.blocked) throw new AdminError(409, out.error);
  return out;
}

/** Hard delete many (each independently; one failure doesn't stop the rest). */
export async function hardDeleteResources(ids: string[], actor: Actor): Promise<{ results: DeleteOutcome[] }> {
  await connectDb();
  const results: DeleteOutcome[] = [];
  for (const id of [...new Set(ids)]) {
    try {
      results.push(await deleteOne(id, actor));
    } catch (err) {
      results.push({ id, ok: false, title: id, error: err instanceof AdminError ? err.message : "Could not delete this item" });
      if (!(err instanceof AdminError)) console.error("bulk delete failed", err instanceof Error ? err.message : err);
    }
  }
  return { results };
}
