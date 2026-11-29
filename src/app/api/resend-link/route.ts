import { after } from "next/server";

import { emailKey } from "@/lib/auth/admin-gate";
import { connectDb } from "@/lib/db/connect";
import { Order } from "@/lib/db/models";
import { t } from "@/lib/i18n/ui";
import { rotateDownloadToken } from "@/lib/payments/orders";
import { sendDownloadLinkEmail } from "@/lib/payments/receipt";
import { audit } from "@/lib/security/audit";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { resendLinkSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/resend-link { email, orderId, lang, turnstileToken } (docs/05-payments.md §6.4).
 * Origin · Zod · strict rate limits (per email+IP, per IP) · Turnstile → if email + order id match
 * a PAID order with active access, rotate the token and email a new link (in after(), so a match
 * and a miss take the same time). The answer is ALWAYS the same generic message.
 */
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  const raw = await request.text();
  if (raw.length > 4 * 1024) return json({ error: "Request too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = resendLinkSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid input" }, 400);
  const { email, orderId, lang, turnstileToken } = parsed.data;

  const ip = clientIp(request.headers);
  const ipHash = hashIp(ip);
  for (const [name, id] of [
    ["resendLinkIp", ipHash],
    ["resendLink", `${emailKey(email)}:${ipHash}`],
  ] as const) {
    const limited = await rateLimit(name, id);
    if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);
  }

  const human = await verifyTurnstile({ token: turnstileToken, action: "resend", ip });
  if (!human.ok) return json({ error: t(lang, "verifyHuman") }, 403);

  after(async () => {
    try {
      await connectDb();
      const match = await Order.exists({ orderId, "buyer.email": email, status: "PAID" });
      if (!match) return;
      const token = await rotateDownloadToken(orderId);
      if (!token) return;
      await audit({ action: "order.resend-link", targetType: "order", targetId: orderId, after: { by: "buyer" }, ipHash });
      await sendDownloadLinkEmail(orderId, token, "resend");
    } catch (err) {
      console.error("resend-link failed", { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });

  return json({ ok: true, message: t(lang, "resendDone") });
}
