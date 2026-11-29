import { actorFrom, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { bulkResourceAction } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { bulkActionSchema } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST: publish / unpublish / archive / set price for many resources. */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, bulkActionSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await bulkResourceAction(input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
