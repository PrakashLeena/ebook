import { authErrorResponse, requireUser } from "@/lib/auth/session";
import { t } from "@/lib/i18n/ui";
import { isPayhereConfigured } from "@/lib/payhere/config";
import { CheckoutError, createOrReuseOrder, payhereFields } from "@/lib/payments/orders";
import { clientIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { checkoutSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/checkout (docs/05-payments.md §4.1): requireUser · Origin · rate limit · Zod ·
 * Turnstile → reuse/create a PENDING order (price from the DB) → server-signed PayHere form.
 */
export async function POST(request: Request) {
  let user;
  try {
    user = await requireUser();
  } catch (err) {
    return authErrorResponse(err);
  }
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid input" }, 400);
  const { resourceId, lang, turnstileToken } = parsed.data;

  const limited = await rateLimit("checkout", user.id);
  if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);

  const human = await verifyTurnstile({ token: turnstileToken, action: "checkout", ip: clientIp(request.headers) });
  if (!human.ok) return json({ error: t(lang, "verifyHuman") }, 403);

  if (!isPayhereConfigured()) return json({ error: "Payments are not configured" }, 503);

  try {
    const { order } = await createOrReuseOrder(user.id, resourceId, lang);
    return json({ orderId: order.orderId, ...payhereFields(order, { id: user.id, email: user.email, name: user.name }, lang) });
  } catch (err) {
    if (err instanceof CheckoutError) {
      return json(
        err.reason === "already-owned"
          ? { error: t(lang, "alreadyOwned"), owned: true, download: `/api/download/${resourceId}?lang=${lang}` }
          : { error: "Not for sale" },
        err.status,
      );
    }
    console.error("checkout failed", err instanceof Error ? err.message : err);
    return json({ error: t(lang, "errorGeneric") }, 500);
  }
}
