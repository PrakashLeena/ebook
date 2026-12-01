import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { effectiveStatus } from "@/lib/payments/expiry";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
const notFound = () => Response.json({ error: "Not found" }, { status: 404, headers });

/**
 * GET /api/orders/[orderId]/status?lang= — polled by the signed-in order owner.
 * The response includes no download credentials or private storage URLs.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/orders/[orderId]/status">) {
  let user;
  try {
    ({ user } = await requireLibraryUser());
  } catch (error) {
    return authErrorResponse(error);
  }
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return notFound();
  const langParam = new URL(request.url).searchParams.get("lang");
  const lang: Lang = (LANGS as readonly string[]).includes(langParam ?? "") ? (langParam as Lang) : "en";

  const limited = await rateLimit("orderStatus", hashIp(clientIp(request.headers)));
  if (!limited.ok) return Response.json({ error: "Too many requests" }, { status: 429, headers: { ...headers, "Retry-After": String(limited.retryAfter) } });

  await connectDb();
  const order = await Order.findOne({ orderId: orderId.data, userId: user.id }, { status: 1, items: 1, expiresAt: 1 }).lean();
  if (!order) return notFound();

  const status = effectiveStatus(order);
  return Response.json({ status, resourceId: String(order.items[0].resourceId), libraryUrl: status === "PAID" ? `/${lang}/library` : null }, { headers });
}
