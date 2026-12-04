import { after } from "next/server";

import { actorFrom, fail, ok, parseBody } from "@/lib/admin/http";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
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
