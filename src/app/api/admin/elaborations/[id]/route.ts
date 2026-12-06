import { updateElaboration } from "@/lib/admin/elaborations";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { objectId } from "@/lib/validation/common";
import { updateElaborationSchema } from "@/lib/validation/elaboration.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** PATCH: paid/free, price, status (archive = soft delete), metadata, replace any single file. */
export const PATCH = withAdmin<RouteContext<"/api/admin/elaborations/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, updateElaborationSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await updateElaboration(id.data, input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
