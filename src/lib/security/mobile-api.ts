import "server-only";

import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";

export const MOBILE_API_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
};

export async function enforceMobileApiLimit(request: Request): Promise<Response | null> {
  const result = await rateLimit("mobileApiRead", hashIp(clientIp(request.headers)));
  return result.ok ? null : tooManyRequests("en", result.retryAfter);
}
