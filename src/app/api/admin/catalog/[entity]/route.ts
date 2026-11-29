import { createCatalogEntity } from "@/lib/admin/catalog";
import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { CATALOG_ENTITIES, type CatalogEntity, catalogSchemas } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isEntity = (v: string): v is CatalogEntity => (CATALOG_ENTITIES as readonly string[]).includes(v);

/** POST /api/admin/catalog/{subjects|categories|sources|presets}: create. */
export const POST = withAdmin<RouteContext<"/api/admin/catalog/[entity]">>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const { entity } = await ctx.params;
  if (!isEntity(entity)) return fail(404, "Not found");
  const input = await parseBody(request, catalogSchemas[entity]);
  if (input instanceof Response) return input;
  try {
    return ok(await createCatalogEntity(entity, input, actorFrom(request, admin.id)), 201);
  } catch (err) {
    return handleAdminError(err);
  }
});
