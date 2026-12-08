import { getPracticeSet } from "@/lib/db/queries/practice";
import { serverEnv } from "@/lib/env";
import { signAttempt } from "@/lib/mcq/token";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { practiceSlugSchema } from "@/lib/validation/mcq.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * POST → a signed attempt token (docs/18 S5). The start time inside it is the server's, so the
 * countdown survives refreshes and can't be reset by the client. Free; rate-limited per IP.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/practice/[slug]/start">) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const slug = practiceSlugSchema.safeParse((await ctx.params).slug);
  if (!slug.success) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });
  const set = await getPracticeSet(slug.data);
  if (!set) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });
  const limited = await rateLimit("practiceStart", hashIp(clientIp(request.headers)));
  if (!limited.ok) return tooManyRequests(set.medium, limited.retryAfter);
  const secret = serverEnv().AUTH_SECRET;
  if (!secret) return Response.json({ error: "Practice is not configured" }, { status: 503, headers: noStore });
  const { token, claims } = signAttempt(set.id, set.durationSec, secret);
  return Response.json({ token, startedAt: claims.t, durationSec: claims.d, serverNow: Date.now() }, { headers: noStore });
}
