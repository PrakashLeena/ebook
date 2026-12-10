import { after } from "next/server";

import { actorFrom, fail, ok, parseBody } from "@/lib/admin/http";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { cancelOrder, deleteOrder, markOrderPaid } from "@/lib/admin/orders";
import { revalidateResources } from "@/lib/admin/revalidate";
import { withAdmin } from "@/lib/auth/route";
import { grantOrderAccess, refundOrder, revokeOrderAccess } from "@/lib/payments/orders";
import { sendLibraryReceipt } from "@/lib/payments/receipt";
import { audit } from "@/lib/security/audit";
import { rejectCrossSite } from "@/lib/security/origin";
import { adminOrderActionSchema, orderIdSchema } from "@/lib/validation/checkout.schema";
import { trusted } from "@/lib/db/trusted";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { action } for ONE order (audited):
 *   refund      — PAID → REFUNDED + access revoked (refund the money in the PayHere dashboard)
 *   revoke      — access revoked, order stays PAID (abuse)
 *   grant       — access restored + download counter reset (PAID orders)
 *   resend-receipt — email a non-secret link to the student's Library
 *   mark-paid   — PENDING/FAILED → PAID by hand (PayHere payment ID + reason), entitlement upsert,
 *                 receipt. The one audited exception to "PAID only via notify" (CLAUDE.md rule 7).
 *   cancel      — PENDING → CANCELLED
 * DELETE: only PENDING / CANCELLED / FAILED orders with no entitlement (docs/19 T4).
 */
export const POST = withAdmin<RouteContext<"/api/admin/orders/[orderId]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return fail(404, "Not found");
  const input = await parseBody(request, adminOrderActionSchema);
  if (input instanceof Response) return input;

  const actor = actorFrom(request, admin.id);
  const id = orderId.data;
  switch (input.action) {
    case "refund": {
      const res = await refundOrder(id, actor);
      if (!res.ok) return fail(res.status, res.error);
      revalidateResources();
      return ok({ ok: true, message: res.message });
    }
    case "revoke": {
      const res = await revokeOrderAccess(id, actor);
      return res.ok ? ok({ ok: true, message: res.message }) : fail(res.status, res.error);
    }
    case "grant": {
      const res = await grantOrderAccess(id, actor);
      return res.ok ? ok({ ok: true, message: res.message }) : fail(res.status, res.error);
    }
    case "mark-paid": {
      const res = await markOrderPaid(id, { paymentId: input.paymentId, reason: input.reason }, actor);
      if (!res.ok) return fail(res.status, res.error);
      if (res.paidUserId) after(() => sendLibraryReceipt(id));
      revalidateResources();
      return ok({ ok: true, message: res.message });
    }
    case "cancel": {
      const res = await cancelOrder(id, input.reason, actor);
      return res.ok ? ok({ ok: true, message: res.message }) : fail(res.status, res.error);
    }
    case "resend-receipt": {
      await connectDb();
      const order = await Order.findOne({ orderId: id, status: "PAID", userId: trusted({ $exists: true }) }, { userId: 1 }).lean();
      if (!order) return fail(409, "Paid order is not linked to a student account");
      await audit({ ...actor, action: "order.resend-receipt", targetType: "order", targetId: id, after: { sent: true } });
      after(() => sendLibraryReceipt(id));
      return ok({ ok: true, message: "Library receipt sent." });
    }
  }
});

export const DELETE = withAdmin<RouteContext<"/api/admin/orders/[orderId]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return fail(404, "Not found");
  const res = await deleteOrder(orderId.data, actorFrom(request, admin.id));
  return res.ok ? ok({ ok: true, message: res.message }) : fail(res.status, res.error);
});
