import { updateDictionaryTerm } from "@/lib/admin/catalog";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { dictionaryUpdateSchema } from "@/lib/validation/admin.schema";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** PATCH: save a term, sync subject/category/source names, regenerate affected titles. */
export const PATCH = withAdmin<RouteContext<"/api/admin/dictionary/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, dictionaryUpdateSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await updateDictionaryTerm(id.data, input.value, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
