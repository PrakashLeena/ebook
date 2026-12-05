import { siteConfig } from "@/config/site";
import { sendEmail } from "@/lib/email/send";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { CONTACT_MAX_BODY, contactSchema } from "@/lib/validation/contact.schema";
import { SITE_NAME } from "@/shared/brand";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Contact form → email to siteConfig.contactEmail (info@annek.tech), reply-to = sender (Origin check, Zod, rate limit, Turnstile). */
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  const raw = await request.text();
  if (raw.length > CONTACT_MAX_BODY) return json({ error: "Too large" }, 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid input" }, 400);
  const input = parsed.data;

  const ip = clientIp(request.headers);
  const limited = await rateLimit("contact", hashIp(ip));
  if (!limited.ok) return tooManyRequests(input.lang, limited.retryAfter);

  const human = await verifyTurnstile({ token: input.turnstileToken, action: "contact", ip });
  if (!human.ok) return json({ error: "Verification failed" }, 403);

  try {
    await sendEmail({
      to: siteConfig.contactEmail,
      replyTo: input.email,
      subject: `[${SITE_NAME} contact] ${input.name}`.slice(0, 150),
      text: `From: ${input.name} <${input.email}>\nLanguage: ${input.lang}\n\n${input.message}`,
    });
  } catch (err) {
    console.error("contact email failed", err instanceof Error ? err.message : err);
    return json({ error: "Could not send" }, 502);
  }
  return json({ ok: true }, 200);
}
