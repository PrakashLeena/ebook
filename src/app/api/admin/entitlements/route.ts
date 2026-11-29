import { actorFrom, fail, ok, parseBody } from "@/lib/admin/http";
import { usersCollection } from "@/lib/admin/users";
import { withAdmin } from "@/lib/auth/route";
import { grantEntitlement, revokeEntitlement } from "@/lib/payments/orders";
import { rejectCrossSite } from "@/lib/security/origin";
import { adminEntitlementSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { action: "grant" | "revoke", email, resourceId } — free access or removal (audited). */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, adminEntitlementSchema);
  if (input instanceof Response) return input;

  const users = await usersCollection();
  const user = await users.findOne({ email: input.email });
  if (!user) return fail(404, "No user with that email (they must log in once first)");

  const actor = actorFrom(request, admin.id);
  const res =
    input.action === "grant"
      ? await grantEntitlement(String(user._id), input.resourceId, actor)
      : await revokeEntitlement(String(user._id), input.resourceId, actor);
  if (!res.ok) return fail(res.status, res.error);
  return ok({ ok: true });
});
