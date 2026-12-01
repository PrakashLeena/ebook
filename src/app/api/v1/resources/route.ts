import { getSubjectResources } from "@/lib/db/queries/resources";
import { enforceMobileApiLimit, MOBILE_API_CACHE_HEADERS } from "@/lib/security/mobile-api";
import { resourceListQuerySchema } from "@/shared/api";
import { resourceListResponseSchema } from "@/shared/resources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await enforceMobileApiLimit(request);
  if (limited) return limited;

  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const input = resourceListQuerySchema.safeParse(query);
  if (!input.success) return Response.json({ error: "Invalid resource query" }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const { subjectId, medium, categoryId } = input.data;
  const resources = await getSubjectResources(subjectId, medium);
  const items = (categoryId ? resources.filter((resource) => resource.categoryId === categoryId) : resources).map(
    ({ id, slug, categoryId: itemCategoryId, sourceId, year, grade, term, part, title, customTitle, isPaid, priceCents, sizeBytes, pages, mime }) => ({
      id,
      slug,
      categoryId: itemCategoryId,
      sourceId,
      year,
      grade,
      term,
      part,
      title,
      customTitle,
      isPaid,
      priceCents,
      sizeBytes,
      pages,
      mime,
    }),
  );
  return Response.json(resourceListResponseSchema.parse({ items }), { headers: MOBILE_API_CACHE_HEADERS });
}
