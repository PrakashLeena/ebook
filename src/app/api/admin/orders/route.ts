import { actorFrom, ok, parseBody } from "@/lib/admin/http";
import { deleteStaleOrders } from "@/lib/admin/orders";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { adminOrderBulkSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { action: "delete-stale", olderThanDays ≥ 7, dryRun } — count first, then delete (audited). */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, adminOrderBulkSchema);
  if (input instanceof Response) return input;
  return ok(await deleteStaleOrders(input.olderThanDays, input.dryRun, actorFrom(request, admin.id)));
});
