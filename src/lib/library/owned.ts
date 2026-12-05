import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";

export async function ownedLibraryItem(userId: string, resourceId: string) {
  await connectDb();
  const resourceObjectId = new Types.ObjectId(resourceId);
  const resource = await Resource.findOne(
    { _id: resourceObjectId, status: "published", isPaid: true, pagesReady: true, pageCount: trusted({ $gte: 1 }) },
    { title: 1, customTitle: 1, pageCount: 1, pagesPrefix: 1, pageWidths: 1, medium: 1 },
  ).lean();
  if (!resource) return null;
  const entitlement = await Entitlement.findOne({ userId, resourceId: resourceObjectId, revoked: false })
    .sort({ updatedAt: -1 })
    .lean();
  if (!entitlement) return null;
  const order = await Order.findOne(
    { orderId: entitlement.orderId, userId, status: "PAID" },
    { orderId: 1, paidAt: 1 },
  ).lean();
  if (!order) return null;
  return { resource, entitlement, order };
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
