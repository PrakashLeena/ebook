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
