import { actorFrom, fail, ok, parseBody } from "@/lib/admin/http";
import { revalidateResources } from "@/lib/admin/revalidate";
import { withAdmin } from "@/lib/auth/route";
import { refundOrder } from "@/lib/payments/orders";
import { rejectCrossSite } from "@/lib/security/origin";
import { adminOrderActionSchema, orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { action: "refund" } — mark a PAID order REFUNDED and revoke its access (audited).
 * The money itself is refunded in the PayHere merchant dashboard.
 */
export const POST = withAdmin<RouteContext<"/api/admin/orders/[orderId]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return fail(404, "Not found");
  const input = await parseBody(request, adminOrderActionSchema);
  if (input instanceof Response) return input;

  const res = await refundOrder(orderId.data, actorFrom(request, admin.id));
  if (!res.ok) return fail(res.status, res.error);
  revalidateResources();
  return ok({ ok: true });
});
