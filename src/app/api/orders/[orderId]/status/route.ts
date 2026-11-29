import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { hasCheckoutCookie } from "@/lib/payments/checkout-cookie";
import { effectiveStatus } from "@/lib/payments/expiry";
import { takeReturnLink } from "@/lib/payments/orders";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";
import { orderIdSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const notFound = () => Response.json({ error: "Not found" }, { status: 404, headers });

/**
 * GET /api/orders/[orderId]/status?lang= — polled by the return page. No login: the caller must
 * hold this order's HttpOnly checkout cookie (else 404 — never reveal that the order exists).
 * When PAID, the download link is included ONCE (first poll or page render that sees it wins).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/orders/[orderId]/status">) {
  const orderId = orderIdSchema.safeParse((await ctx.params).orderId);
  if (!orderId.success) return notFound();
  const langParam = new URL(request.url).searchParams.get("lang");
  const lang: Lang = (LANGS as readonly string[]).includes(langParam ?? "") ? (langParam as Lang) : "en";

  const limited = await rateLimit("orderStatus", hashIp(clientIp(request.headers)));
  if (!limited.ok) return Response.json({ error: "Too many requests" }, { status: 429, headers: { ...headers, "Retry-After": String(limited.retryAfter) } });

  await connectDb();
  const order = await Order.findOne({ orderId: orderId.data }, { status: 1, items: 1, expiresAt: 1, checkoutNonceHash: 1 }).lean();
  if (!order || !(await hasCheckoutCookie(orderId.data, order.checkoutNonceHash))) return notFound();

  const status = effectiveStatus(order);
  const downloadUrl = status === "PAID" ? await takeReturnLink(orderId.data, lang) : null;
  return Response.json({ status, resourceId: String(order.items[0].resourceId), downloadUrl }, { headers });
}
