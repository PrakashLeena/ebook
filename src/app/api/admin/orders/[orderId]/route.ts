import { after } from "next/server";

import { actorFrom, fail, ok, parseBody } from "@/lib/admin/http";
import { revalidateResources } from "@/lib/admin/revalidate";
import { withAdmin } from "@/lib/auth/route";
import { adminResendLink, grantOrderAccess, refundOrder, revokeOrderAccess } from "@/lib/payments/orders";
import { sendDownloadLinkEmail } from "@/lib/payments/receipt";
import { rejectCrossSite } from "@/lib/security/origin";
import { adminOrderActionSchema, orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { action } for ONE order (audited):
 *   refund      — PAID → REFUNDED + access revoked (refund the money in the PayHere dashboard)
 *   revoke      — access revoked, order stays PAID (abuse)
 *   grant       — access restored + download counter reset (PAID orders)
 *   resend-link — rotate the token and email the buyer a new link (old links stop working)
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
    case "resend-link": {
      const res = await adminResendLink(id, actor);
      if (!res.ok) return fail(res.status, res.error);
      const token = res.token;
      if (token) after(() => sendDownloadLinkEmail(id, token, "resend"));
      return ok({ ok: true, message: res.message });
    }
  }
});
