import { after } from "next/server";

import { isPayhereConfigured } from "@/lib/payhere/config";
import { notifySchema } from "@/lib/payhere/verify";
import { applyNotify } from "@/lib/payments/orders";
import { sendDownloadLinkEmail } from "@/lib/payments/receipt";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PayHere only needs a 200; the body is never inspected. Same answer for every outcome. */
const OK = () => new Response("OK", { status: 200, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });

/**
 * POST /api/payhere/notify — server-to-server from PayHere (docs/05-payments.md §4.2).
 * No session, no Origin check (PayHere has none), but rate limited and logged.
 * An order becomes PAID only here, and only when md5sig, merchant_id, amount, currency AND
 * status all check out. On that PAID transition a download token is created (only its hash is
 * stored) and the link is emailed to the buyer. Logs never contain the secret, the token or the
 * raw payload — only order id, status code and the boolean check results.
 */
export async function POST(request: Request) {
  const ipHash = hashIp(clientIp(request.headers));
  const limited = await rateLimit("notify", ipHash);
  if (!limited.ok) return new Response("Too Many Requests", { status: 429, headers: { "Retry-After": String(limited.retryAfter) } });

  if (!isPayhereConfigured()) {
    console.error("payhere notify: merchant not configured");
    return OK();
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    console.warn("payhere notify: unreadable body");
    return OK();
  }
  const raw: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") raw[k] = v;

  const parsed = notifySchema.safeParse(raw);
  if (!parsed.success) {
    console.warn("payhere notify: invalid payload", { fields: parsed.error.issues.map((i) => i.path.join(".")) });
    return OK();
  }

  try {
    const outcome = await applyNotify(parsed.data, ipHash);
    console.info("payhere notify", {
      orderId: outcome.orderId,
      statusCode: parsed.data.status_code,
      found: outcome.found,
      checks: outcome.checks,
      action: outcome.action,
    });
    const paid = outcome.paidNow;
    if (paid) after(() => sendDownloadLinkEmail(outcome.orderId, paid.token, "paid"));
  } catch (err) {
    // Still 200: PayHere retries on non-200, and a retry won't fix a server bug. Logged for us.
    console.error("payhere notify failed", { orderId: parsed.data.order_id, error: err instanceof Error ? err.message : String(err) });
  }
  return OK();
}
