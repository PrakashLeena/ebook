import { getCatalog } from "@/lib/db/queries/catalog";
import { GRADES, LEVELS, STREAMS } from "@/shared/i18n/locales";
import { catalogResponseSchema } from "@/shared/catalog";
import { enforceMobileApiLimit, MOBILE_API_CACHE_HEADERS } from "@/lib/security/mobile-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await enforceMobileApiLimit(request);
  if (limited) return limited;

  const response = {
    catalog: await getCatalog(),
    levels: LEVELS,
    streams: STREAMS,
    grades: GRADES,
  };
  return Response.json(catalogResponseSchema.parse(response), { headers: MOBILE_API_CACHE_HEADERS });
}
