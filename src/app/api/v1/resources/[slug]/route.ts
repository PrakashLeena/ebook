import { findResourceBySlug, getResourceDetail } from "@/lib/db/queries/resourcePage";
import { enforceMobileApiLimit, MOBILE_API_CACHE_HEADERS } from "@/lib/security/mobile-api";
import { resourceDetailParamsSchema, resourceDetailQuerySchema } from "@/shared/api";
import { resourceDetailResponseSchema } from "@/shared/resources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/resources/[slug]">) {
  const limited = await enforceMobileApiLimit(request);
  if (limited) return limited;

  const params = await ctx.params;
  const parsedParams = resourceDetailParamsSchema.safeParse(params);
  const input = resourceDetailQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!input.success || !parsedParams.success) {
    return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const hit = await findResourceBySlug(parsedParams.data.slug);
  if (!hit || hit.status !== "published" || hit.medium !== input.data.medium) {
    return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const detail = await getResourceDetail(hit.id, hit.subjectId);
  if (!detail) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const resource = {
    id: detail.id,
    slug: detail.slug,
    level: detail.level,
    subjectId: detail.subjectId,
    medium: detail.medium,
    title: detail.title,
    customTitle: detail.customTitle,
    description: detail.description,
    isPaid: detail.isPaid,
    priceCents: detail.priceCents,
    year: detail.year,
    grade: detail.grade,
    term: detail.term,
    part: detail.part,
    sizeBytes: detail.sizeBytes,
    pages: detail.pages,
    pageCount: "pageCount" in detail ? detail.pageCount : undefined,
    mime: detail.mime,
  };
  return Response.json(resourceDetailResponseSchema.parse({ resource }), { headers: MOBILE_API_CACHE_HEADERS });
}
