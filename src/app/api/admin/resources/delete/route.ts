import { hardDeleteResources, planDeletion } from "@/lib/admin/deleteResource";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { deletePlanQuerySchema, hardDeleteSchema } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** GET ?ids=a,b: what a hard delete would remove + what blocks it (nothing changes). */
export const GET = withAdmin(async (request) => {
  const query = deletePlanQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return fail(400, "Invalid ids");
  try {
    return ok({ items: await planDeletion(query.data.ids) });
  } catch (err) {
    return handleAdminError(err);
  }
});

/** POST { ids, confirm: "DELETE" }: hard delete each (docs/18 S1); per-item results. */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, hardDeleteSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await hardDeleteResources(input.ids, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
