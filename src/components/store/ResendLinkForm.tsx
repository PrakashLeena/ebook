"use client";

import { Mail } from "lucide-react";
import { useState } from "react";

import { Turnstile } from "@/components/ui/Turnstile";

export type ResendStrings = {
  emailLabel: string;
  orderNumber: string;
  send: string;
  done: string;
  invalidEmail: string;
  invalidOrderNumber: string;
  tooManyRequests: string;
  verifyHuman: string;
  errorGeneric: string;
};

const ORDER_RE = /^EB-[A-Za-z0-9_-]{16}$/;

/**
 * Email + order number + Turnstile → POST /api/resend-link. The server always answers with the
 * same message, so this form shows `done` whether or not the details matched a paid order.
 */
export function ResendLinkForm({ lang, siteKey, strings }: { lang: string; siteKey: string | undefined; strings: ResendStrings }) {
  const [email, setEmail] = useState("");
  const [orderId, setOrderId] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const order = orderId.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(strings.invalidEmail);
    if (!ORDER_RE.test(order)) return setError(strings.invalidOrderNumber);
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/resend-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, orderId: order, lang, turnstileToken: token }),
    }).catch(() => null);
    setBusy(false);
    setToken(null);
    setWidgetKey((k) => k + 1); // tokens are single-use
    if (res?.ok) return setDone(true);
    setError(res?.status === 429 ? strings.tooManyRequests : res?.status === 403 ? strings.verifyHuman : strings.errorGeneric);
  }

  if (done) {
    return (
      <p role="status" className="rounded-xl border border-free/30 bg-free-tint px-4 py-4 font-semibold text-free">
        {strings.done}
      </p>
    );
  }

  const input =
    "min-h-12 w-full rounded-[10px] border border-line bg-card px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-focus";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      {error ? (
        <p role="alert" className="rounded-[10px] border border-margin/30 bg-margin/5 px-3 py-2 text-sm text-margin">
          {error}
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {strings.emailLabel}
        <input type="email" inputMode="email" autoComplete="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {strings.orderNumber}
        <input
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={19}
          placeholder="EB-…"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
          className={`${input} font-mono`}
        />
      </label>
      {siteKey ? <Turnstile key={widgetKey} siteKey={siteKey} action="resend" lang={lang} onToken={setToken} /> : null}
      <button
        type="submit"
        disabled={busy || !token}
        className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-ink px-4 font-bold text-white disabled:opacity-50"
      >
        <Mail aria-hidden size={18} />
        {strings.send}
      </button>
    </form>
  );
}
