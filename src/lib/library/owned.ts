import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Category, Entitlement, Order, ReadingProgress, Resource } from "@/lib/db/models";
import { ELABORATIONS } from "@/shared/categories";
import { trusted } from "@/lib/db/trusted";

/**
 * One item the student may open in the page-image reader: a paid item they bought (entitlement +
 * PAID order), or — signed in is enough — a FREE elaboration (docs/14 R2; entitlement/order null,
 * progress in ReadingProgress). Caller must have authenticated `userId`.
 */
export async function ownedLibraryItem(userId: string, resourceId: string) {
  await connectDb();
  const resourceObjectId = new Types.ObjectId(resourceId);
  const resource = await Resource.findOne(
    { _id: resourceObjectId, status: "published", format: trusted({ $nin: ["html-notes", "html-video", "mp4"] as ("html-notes" | "html-video" | "mp4")[] }), pagesReady: true, pageCount: trusted({ $gte: 1 }) },
    { title: 1, customTitle: 1, pageCount: 1, pagesPrefix: 1, pageWidths: 1, medium: 1, isPaid: 1, categoryId: 1 },
  ).lean();
  if (!resource) return null;
  if (!resource.isPaid) {
    const elab = await Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean();
    if (!elab || String(elab._id) !== String(resource.categoryId)) return null;
    const progress = await ReadingProgress.findOne({ userId, resourceId: resourceObjectId }, { lastReadPage: 1 }).lean();
    return { resource, entitlement: null, order: null, lastReadPage: progress?.lastReadPage ?? 1 };
  }
  const entitlement = await Entitlement.findOne({ userId, resourceId: resourceObjectId, revoked: false })
    .sort({ updatedAt: -1 })
    .lean();
  if (!entitlement) return null;
  const order = await Order.findOne(
    { orderId: entitlement.orderId, userId, status: "PAID" },
    { orderId: 1, paidAt: 1 },
  ).lean();
  if (!order) return null;
  return { resource, entitlement, order, lastReadPage: entitlement.lastReadPage ?? 1 };
}

/**
 * Which of `resourceIds` the student can open (docs/13 B5 Save): published FREE elaborations (any
 * signed-in student), or paid items with an un-revoked entitlement whose order is PAID.
 * Caller must have authenticated `userId`.
 */
export async function openableIds(userId: string, resourceIds: string[]): Promise<Set<string>> {
  if (resourceIds.length === 0) return new Set();
  await connectDb();
  const ids = [...new Set(resourceIds)].map((id) => new Types.ObjectId(id));
  const [elab, resources] = await Promise.all([
    Category.findOne({ slug: ELABORATIONS }, { _id: 1 }).lean(),
    Resource.find({ _id: trusted({ $in: ids }), status: "published" }, { isPaid: 1, categoryId: 1 }).lean(),
  ]);
  const out = new Set<string>();
  const paid: Types.ObjectId[] = [];
  for (const r of resources) {
    if (r.isPaid) paid.push(r._id);
    else if (elab && String(r.categoryId) === String(elab._id)) out.add(String(r._id));
  }
  if (paid.length > 0) {
    const ents = await Entitlement.find({ userId, resourceId: trusted({ $in: paid }), revoked: false }, { resourceId: 1, orderId: 1 }).lean();
    const orders = await Order.find(
      { userId, orderId: trusted({ $in: [...new Set(ents.map((e) => e.orderId))] }), status: "PAID" },
      { orderId: 1 },
    ).lean();
    const paidOrders = new Set(orders.map((o) => o.orderId));
    for (const e of ents) if (paidOrders.has(e.orderId)) out.add(String(e.resourceId));
  }
  return out;
}

/**
 * What a student can open in their Library: un-revoked entitlements whose order is PAID, on
 * published paid resources with rendered pages. Shared by GET /api/library and GET /api/me/owned.
 * Caller must have connected to the DB and authenticated `userId`.
 */
export async function ownedLibrary(userId: string) {
  const entitlements = await Entitlement.find({ userId, revoked: false }, { resourceId: 1, orderId: 1, lastReadPage: 1 }).lean();
  const orders = await Order.find(
    { userId, orderId: trusted({ $in: entitlements.map((entitlement) => entitlement.orderId) }), status: "PAID" },
    { orderId: 1, paidAt: 1 },
  ).lean();
  const orderById = new Map(orders.map((order) => [order.orderId, order]));
  const paidEntitlements = entitlements.filter((entitlement) => orderById.has(entitlement.orderId));
  const resourceIds = [...new Set(paidEntitlements.map((entitlement) => String(entitlement.resourceId)))].map((id) => new Types.ObjectId(id));
  const resources = await Resource.find(
    { _id: trusted({ $in: resourceIds }), status: "published", isPaid: true, pagesReady: true, pageCount: trusted({ $gte: 1 }) },
    { title: 1, customTitle: 1, pageCount: 1, medium: 1 },
  ).lean();
  return { resources, paidEntitlements, orderById };
}
