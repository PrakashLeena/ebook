import { Types } from "mongoose";

import { authErrorResponse, requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { effectiveStatus } from "@/lib/payments/expiry";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

/**
 * GET /api/orders/[orderId]/status — polled by the return page. Ownership comes from the
 * session: someone else's order id is a 404 (never reveal that it exists).
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/orders/[orderId]/status">) {
  let user;
  try {
    user = await requireUser();
  } catch (err) {
    return authErrorResponse(err);
  }
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return Response.json({ error: "Not found" }, { status: 404, headers });

  await connectDb();
  const userId = new Types.ObjectId(user.id);
  const order = await Order.findOne({ orderId: orderId.data, userId }, { status: 1, items: 1, expiresAt: 1 }).lean();
  if (!order) return Response.json({ error: "Not found" }, { status: 404, headers });

  const status = effectiveStatus(order);
  const resourceId = order.items[0].resourceId;
  let downloadsLeft: number | undefined;
  if (status === "PAID") {
    const [ent, res] = await Promise.all([
      Entitlement.findOne({ userId, resourceId, revoked: false }, { downloadsUsed: 1 }).lean(),
      Resource.findById(resourceId, { maxDownloadsPerPurchase: 1 }).lean(),
    ]);
    if (ent && res) downloadsLeft = Math.max(0, res.maxDownloadsPerPurchase - ent.downloadsUsed);
  }
  return Response.json({ status, resourceId: String(resourceId), downloadsLeft }, { headers });
}
