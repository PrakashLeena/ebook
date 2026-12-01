import { getCatalog } from "@/lib/db/queries/catalog";
import { getPastPaperHubSubjects } from "@/lib/db/queries/resources";
import { enforceMobileApiLimit, MOBILE_API_CACHE_HEADERS } from "@/lib/security/mobile-api";
import { hubResponseSchema } from "@/shared/resources";
import { hubQuerySchema } from "@/shared/api";
import { isLevel } from "@/shared/i18n/locales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/hubs/[level]">) {
  const limited = await enforceMobileApiLimit(request);
  if (limited) return limited;

  const { level } = await ctx.params;
  const input = hubQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!input.success || !isLevel(level) || (level !== "al" && level !== "ol")) {
    return Response.json({ error: "Invalid hub query" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const catalog = await getCatalog();
  const category = catalog.categories.find((entry) => entry.slug === "past-papers" && entry.levels.includes(level));
  if (!category) return Response.json({ subjects: [] }, { headers: MOBILE_API_CACHE_HEADERS });

  const subjects = await getPastPaperHubSubjects(level, input.data.medium, category.id);
  return Response.json(hubResponseSchema.parse({ subjects }), { headers: MOBILE_API_CACHE_HEADERS });
}
