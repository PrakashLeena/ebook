import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { setResourceThumbnail } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { thumbnailSchema } from "@/lib/validation/admin.schema";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST: attach the page-1 WebP thumbnail the admin browser rendered and uploaded (docs/09 §B4). */
export const POST = withAdmin<RouteContext<"/api/admin/resources/[id]/thumbnail">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, thumbnailSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await setResourceThumbnail(id.data, input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
