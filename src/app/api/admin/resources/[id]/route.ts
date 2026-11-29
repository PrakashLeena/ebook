import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { updateResource } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { updateResourceSchema } from "@/lib/validation/admin.schema";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** PATCH: edit metadata, replace the file, toggle free/paid (moves the R2 object), change status. */
export const PATCH = withAdmin<RouteContext<"/api/admin/resources/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, updateResourceSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await updateResource(id.data, input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
