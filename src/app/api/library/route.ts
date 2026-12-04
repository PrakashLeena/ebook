import { Types } from "mongoose";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { libraryItemFields } from "@/lib/library/presentation";
import { trusted } from "@/lib/db/trusted";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await requireLibraryUser();
    await connectDb();
    const entitlements = await Entitlement.find({ userId: user.id, revoked: false }, { resourceId: 1, orderId: 1, lastReadPage: 1 }).lean();
    const orders = await Order.find(
      { userId: user.id, orderId: trusted({ $in: entitlements.map((entitlement) => entitlement.orderId) }), status: "PAID" },
      { orderId: 1, paidAt: 1 },
    ).lean();
    const orderById = new Map(orders.map((order) => [order.orderId, order]));
    const paidEntitlements = entitlements.filter((entitlement) => orderById.has(entitlement.orderId));
    const resourceIds = [...new Set(paidEntitlements.map((entitlement) => String(entitlement.resourceId)))].map((id) => new Types.ObjectId(id));
    const resources = await Resource.find(
      { _id: trusted({ $in: resourceIds }), status: "published", isPaid: true, pagesReady: true, pageCount: trusted({ $gte: 1 }) },
      { title: 1, customTitle: 1, pageCount: 1, medium: 1 },
    ).lean();
    const byResource = new Map<string, (typeof paidEntitlements)[number]>();
    for (const entitlement of paidEntitlements) {
      const key = String(entitlement.resourceId);
      if (!byResource.has(key)) byResource.set(key, entitlement);
    }
    return Response.json(
      {
        items: resources.map((resource) => {
          const id = String(resource._id);
          const entitlement = byResource.get(id);
          const order = entitlement ? orderById.get(entitlement.orderId) : undefined;
          return {
            ...libraryItemFields({
              id,
              medium: resource.medium,
              title: resource.title,
              customTitle: resource.customTitle,
              pageCount: resource.pageCount,
              lastReadPage: entitlement?.lastReadPage,
            }),
            orderId: entitlement?.orderId,
            paidAt: order?.paidAt?.toISOString() ?? null,
            watermark: { name: user.name, email: user.email },
          };
        }),
      },
      { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
