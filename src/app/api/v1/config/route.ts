import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { enforceMobileApiLimit, MOBILE_API_CACHE_HEADERS } from "@/lib/security/mobile-api";
import { appConfigResponseSchema } from "@/shared/resources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await enforceMobileApiLimit(request);
  if (limited) return limited;

  const config = appConfigResponseSchema.parse({ turnstileSiteKey: turnstileSiteKey() ?? null });
  return Response.json(config, { headers: MOBILE_API_CACHE_HEADERS });
}
