import { t } from "@/lib/i18n/ui";
import { isPayhereConfigured } from "@/lib/payhere/config";
import { setCheckoutCookie } from "@/lib/payments/checkout-cookie";
import { CheckoutError, createGuestOrder, payhereFields } from "@/lib/payments/orders";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { checkoutSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/checkout (docs/05-payments.md §4.1) — guest checkout, no login:
 * Origin · rate limit (per IP) · Zod (buyer name/email/phone) · Turnstile → new PENDING order
 * (price from the DB) + HttpOnly checkout cookie → server-signed PayHere form.
 */
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  const raw = await request.text();
  if (raw.length > 8 * 1024) return json({ error: "Request too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    const lang = typeof (body as { lang?: unknown })?.lang === "string" ? (body as { lang: string }).lang : "en";
    const l = lang === "ta" || lang === "si" ? lang : "en";
    return json({ error: t(l, "checkDetails"), invalid: [...new Set(parsed.error.issues.map((i) => i.path.at(-1)))] }, 400);
  }
  const { resourceId, lang, buyer, turnstileToken } = parsed.data;

  const ip = clientIp(request.headers);
  const limited = await rateLimit("checkout", hashIp(ip));
  if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);

  const human = await verifyTurnstile({ token: turnstileToken, action: "checkout", ip });
  if (!human.ok) return json({ error: t(lang, "verifyHuman") }, 403);

  if (!isPayhereConfigured()) return json({ error: "Payments are not configured" }, 503);

  try {
    const { order, nonce } = await createGuestOrder(buyer, resourceId, lang);
    await setCheckoutCookie(order.orderId, nonce);
    return json({ orderId: order.orderId, ...payhereFields(order, lang) });
  } catch (err) {
    if (err instanceof CheckoutError) return json({ error: "Not for sale" }, err.status);
    console.error("checkout failed", err instanceof Error ? err.message : err);
    return json({ error: t(lang, "errorGeneric") }, 500);
  }
}
