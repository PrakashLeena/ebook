import "server-only";

import { serverEnv } from "@/lib/env";
import { allowDevFallbacks, warnOnce } from "@/lib/runtime";

export type EmailMessage = {
  to: string | string[];
  subject: string;
  text: string;
  replyTo?: string;
};

/**
 * Send through Resend's REST API (no SDK needed). In development without RESEND_API_KEY the
 * message is printed to the server console instead; in production a missing key is an error.
 */
export async function sendEmail(msg: EmailMessage): Promise<void> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY) {
    if (!allowDevFallbacks()) throw new Error("RESEND_API_KEY is required in production");
    warnOnce("email", "RESEND_API_KEY not set — emails are printed to this console (development only).");
    console.info(
      `\n──── email (dev, not sent) ────\nTo: ${[msg.to].flat().join(", ")}\nSubject: ${msg.subject}\n\n${msg.text}\n──────────────────────────────\n`,
    );
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [msg.to].flat(),
      subject: msg.subject,
      text: msg.text,
      ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    // Never log the API key or the message body (may contain PII).
    throw new Error(`Resend send failed: HTTP ${res.status}`);
  }
}
