import { deleteMcqSet, setMcqStatus } from "@/lib/admin/mcq";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { objectId } from "@/lib/validation/common";
import { mcqPatchSchema } from "@/lib/validation/mcq.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH { status }: publish / unpublish a set. */
export const PATCH = withAdmin<RouteContext<"/api/admin/mcq/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, mcqPatchSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await setMcqStatus(id.data, input.status, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});

/** DELETE: the set, its images (public mcq/{id}/) and its saved attempts. */
export const DELETE = withAdmin<RouteContext<"/api/admin/mcq/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  try {
    return ok(await deleteMcqSet(id.data, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
