import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { applyUserAction } from "@/lib/admin/users";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { userActionSchema } from "@/lib/validation/admin.schema";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH { action: promote | demote | ban | unban } (audited; no self-demote or self-ban). */
export const PATCH = withAdmin<RouteContext<"/api/admin/users/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, userActionSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await applyUserAction(id.data, input.action, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
