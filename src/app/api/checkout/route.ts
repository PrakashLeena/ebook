import { t } from "@/shared/i18n/ui";
import { isPayhereConfigured } from "@/lib/payhere/config";
import { CheckoutError, createStudentOrder, payhereFields } from "@/lib/payments/orders";
import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { checkoutSchema } from "@/lib/validation/checkout.schema";
import { Types } from "mongoose";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/checkout (docs/05-payments.md §4.1) — guest checkout, no login:
 * Origin · student session · rate limit · Zod · Turnstile → PENDING order and signed PayHere form.
 */
export async function POST(request: Request) {
  let user;
  try {
    ({ user } = await requireLibraryUser());
    if (user.role !== "STUDENT") return json({ error: "Student account required" }, 403);
  } catch (err) {
    return authErrorResponse(err);
  }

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
    const profile = user as typeof user & { phone?: string | null };
    const phone = profile.phone?.trim() || buyer.phone;
    if (!profile.phone?.trim()) {
      const conn = await connectDb();
      await conn.connection.db!.collection("user").updateOne(
        { _id: user.id as unknown as Types.ObjectId },
        { $set: { phone } },
      );
    }
    const parts = user.name.trim().split(/\s+/);
    const studentBuyer = {
      firstName: parts[0]?.slice(0, 50) || "Student",
      lastName: parts.slice(1).join(" ").slice(0, 50) || "Account",
      email: user.email.trim().toLowerCase(),
      phone,
    };
    const { order } = await createStudentOrder(user.id, studentBuyer, resourceId, lang);
    return json({ orderId: order.orderId, ...payhereFields(order, lang) });
  } catch (err) {
    if (err instanceof CheckoutError) return json({ error: err.status === 409 ? t(lang, "alreadyOwned") : "Not for sale" }, err.status);
    console.error("checkout failed", err instanceof Error ? err.message : err);
    return json({ error: t(lang, "errorGeneric") }, 500);
  }
}
