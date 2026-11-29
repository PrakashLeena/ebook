import { actorFrom, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { bulkCreateResources } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { bulkCreateSchema } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** POST: create up to 50 resources sharing metadata (each row succeeds or fails on its own). */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, bulkCreateSchema, 256 * 1024);
  if (input instanceof Response) return input;
  try {
    return ok(await bulkCreateResources(input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
