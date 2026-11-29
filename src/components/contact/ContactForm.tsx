"use client";

import { Send } from "lucide-react";
import { useState } from "react";

import { Turnstile } from "@/components/ui/Turnstile";

export type ContactStrings = {
  yourName: string;
  emailLabel: string;
  message: string;
  send: string;
  messageSent: string;
  invalidEmail: string;
  tooManyRequests: string;
  verifyHuman: string;
  errorGeneric: string;
};

export function ContactForm({ lang, siteKey, strings }: { lang: string; siteKey: string | undefined; strings: ContactStrings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(strings.invalidEmail);
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, message, lang, turnstileToken: token }),
    });
    setBusy(false);
    setToken(null);
    setWidgetKey((k) => k + 1); // tokens are single-use
    if (res.ok) {
      setSent(true);
      return;
    }
    setError(res.status === 429 ? strings.tooManyRequests : res.status === 403 ? strings.verifyHuman : strings.errorGeneric);
  }

  if (sent) {
    return (
      <p role="status" className="rounded-xl border border-free/30 bg-free-tint px-4 py-4 font-semibold text-free">
        {strings.messageSent}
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
        {strings.yourName}
        <input required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {strings.emailLabel}
        <input
          type="email"
          inputMode="email"
          required
          maxLength={200}
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {strings.message}
        <textarea
          required
          minLength={10}
          maxLength={4000}
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${input} py-2`}
        />
      </label>
      {siteKey ? <Turnstile key={widgetKey} siteKey={siteKey} action="contact" lang={lang} onToken={setToken} /> : null}
      <button
        type="submit"
        disabled={busy || !token || name.trim().length === 0 || message.trim().length < 10}
        className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-ink px-4 font-bold text-white disabled:opacity-50"
      >
        <Send aria-hidden size={18} />
        {strings.send}
      </button>
    </form>
  );
}
