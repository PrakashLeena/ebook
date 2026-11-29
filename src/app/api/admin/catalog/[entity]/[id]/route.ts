import { updateCatalogEntity } from "@/lib/admin/catalog";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { CATALOG_ENTITIES, type CatalogEntity, catalogSchemas } from "@/lib/validation/admin.schema";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // name changes regenerate resource titles

const isEntity = (v: string): v is CatalogEntity => (CATALOG_ENTITIES as readonly string[]).includes(v);

/** PATCH /api/admin/catalog/{entity}/{id}: full update (the slug is fixed forever). */
export const PATCH = withAdmin<RouteContext<"/api/admin/catalog/[entity]/[id]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const { entity, id } = await ctx.params;
  const parsedId = objectId.safeParse(id);
  if (!isEntity(entity) || !parsedId.success) return fail(404, "Not found");
  const input = await parseBody(request, catalogSchemas[entity]);
  if (input instanceof Response) return input;
  try {
    return ok(await updateCatalogEntity(entity, parsedId.data, input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
