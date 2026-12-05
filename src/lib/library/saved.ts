import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Category, Resource, SavedItem } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ELABORATIONS } from "@/shared/categories";
import type { L3, Lang, Level, ResourceFormat } from "@/shared/i18n/locales";

import { openableIds } from "./owned";

/** Most items one student may keep saved. */
export const SAVED_MAX = 500;

export type SavedView = {
  id: string;
  slug: string;
  medium: Lang;
  level: Level;
  subjectId: string;
  year?: number;
  title: L3;
  customTitle?: Partial<L3>;
  isPaid: boolean;
  format: ResourceFormat;
  elaboration: boolean;
  savedAt: string;
};

/**
 * The student's saved items, newest first — only those they can still open (an item that was
 * unpublished, refunded or revoked drops out; its SavedItem row stays and returns if it comes back).
 */
export async function listSaved(userId: string): Promise<SavedView[]> {
  await connectDb();
  const rows = await SavedItem.find({ userId }, { resourceId: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(SAVED_MAX).lean();
  if (rows.length === 0) return [];
  const ids = rows.map((r) => String(r.resourceId));
  const [open, elab, docs] = await Promise.all([
    openableIds(userId, ids),
    Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean(),
    Resource.find(
      { _id: trusted({ $in: ids.map((id) => new Types.ObjectId(id)) }), status: "published" },
      { slug: 1, medium: 1, level: 1, subjectId: 1, year: 1, title: 1, customTitle: 1, isPaid: 1, format: 1, categoryId: 1 },
    ).lean(),
  ]);
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const out: SavedView[] = [];
  for (const row of rows) {
    const id = String(row.resourceId);
    const d = byId.get(id);
    if (!d || !open.has(id)) continue;
    out.push({
      id,
      slug: d.slug,
      medium: d.medium,
      level: d.level,
      subjectId: String(d.subjectId),
      year: d.year ?? undefined,
      title: { ta: d.title.ta ?? "", en: d.title.en ?? "", si: d.title.si ?? "" },
      customTitle: d.customTitle ? { ta: d.customTitle.ta ?? undefined, en: d.customTitle.en ?? undefined, si: d.customTitle.si ?? undefined } : undefined,
      isPaid: d.isPaid,
      format: d.format ?? "pdf",
      elaboration: elab != null && String(elab._id) === String(d.categoryId),
      savedAt: (row as { createdAt?: Date }).createdAt?.toISOString() ?? new Date(0).toISOString(),
    });
  }
  return out;
}

/** Ids of the student's saved items (for Save buttons' initial state). */
export async function savedIdSet(userId: string): Promise<Set<string>> {
  await connectDb();
  const rows = await SavedItem.find({ userId }, { resourceId: 1 }).limit(SAVED_MAX).lean();
  return new Set(rows.map((r) => String(r.resourceId)));
}
