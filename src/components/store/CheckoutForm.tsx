"use client";

import { LoaderCircle, Lock } from "lucide-react";
import { useState } from "react";

import { Turnstile } from "@/components/ui/Turnstile";

export type CheckoutStrings = {
  pay: string; // already filled: "Pay Rs. 350 with PayHere"
  redirecting: string;
  verifyHuman: string;
  tooManyRequests: string;
  errorGeneric: string;
  checkDetails: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  hint: string;
};

type Field = "firstName" | "lastName" | "email" | "phone";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{9,15}$/;

/** Light client checks (the server's Zod schema is the real one). */
function invalidFields(v: Record<Field, string>): Field[] {
  const bad: Field[] = [];
  if (!v.firstName.trim()) bad.push("firstName");
  if (!v.lastName.trim()) bad.push("lastName");
  if (!EMAIL_RE.test(v.email.trim())) bad.push("email");
  if (!PHONE_RE.test(v.phone.replace(/[\s()-]/g, ""))) bad.push("phone");
  return bad;
}

/**
 * Guest checkout — no account. Name / email / mobile + Turnstile → POST /api/checkout → the
 * server sets the HttpOnly checkout cookie and returns a signed PayHere form, which we submit
 * (the hash is never computed in the browser).
 */
export function CheckoutForm({
  resourceId,
  lang,
  siteKey,
  strings,
}: {
  resourceId: string;
  lang: string;
  siteKey: string | undefined;
  strings: CheckoutStrings;
}) {
  const [values, setValues] = useState<Record<Field, string>>({ firstName: "", lastName: "", email: "", phone: "" });
  const [bad, setBad] = useState<Field[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    const invalid = invalidFields(values);
    setBad(invalid);
    if (invalid.length > 0) return setError(strings.checkDetails);
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ resourceId, lang, buyer: values, turnstileToken: token }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { action?: string; fields?: Record<string, string>; error?: string; invalid?: unknown } | null;
    setToken(null);
    setWidgetKey((k) => k + 1); // single-use token

    if (res?.ok && data?.action && data.fields) {
      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.action;
      for (const [name, value] of Object.entries(data.fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit(); // stays "busy" while the browser navigates to PayHere
      return;
    }
    setBusy(false);
    if (res?.status === 400) {
      const fields = data?.invalid;
      if (Array.isArray(fields)) setBad(fields.filter((f): f is Field => ["firstName", "lastName", "email", "phone"].includes(String(f))));
      return setError(strings.checkDetails);
    }
    setError(res?.status === 429 ? strings.tooManyRequests : res?.status === 403 ? strings.verifyHuman : (data?.error ?? strings.errorGeneric));
  }

  const input = (field: Field) =>
    `min-h-12 w-full rounded-[10px] border bg-card px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-focus ${
      bad.includes(field) ? "border-margin" : "border-line"
    }`;
  const set = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [field]: e.target.value }));

  return (
    <form onSubmit={pay} className="flex flex-col gap-3" noValidate>
      <p className="text-sm text-ink-2">{strings.hint}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {strings.firstName}
          <input autoComplete="given-name" maxLength={50} value={values.firstName} onChange={set("firstName")} aria-invalid={bad.includes("firstName")} className={input("firstName")} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {strings.lastName}
          <input autoComplete="family-name" maxLength={50} value={values.lastName} onChange={set("lastName")} aria-invalid={bad.includes("lastName")} className={input("lastName")} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {strings.email}
        <input type="email" inputMode="email" autoComplete="email" maxLength={200} value={values.email} onChange={set("email")} aria-invalid={bad.includes("email")} className={input("email")} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {strings.phone}
        <input type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="07X XXX XXXX" value={values.phone} onChange={set("phone")} aria-invalid={bad.includes("phone")} className={input("phone")} />
      </label>
      {siteKey ? <Turnstile key={widgetKey} siteKey={siteKey} action="checkout" lang={lang} onToken={setToken} /> : null}
      {error ? (
        <p role="alert" className="rounded-[10px] border border-margin/30 bg-margin/5 px-3 py-2 text-sm text-margin">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy || !token}
        className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-paid px-4 font-bold text-white disabled:opacity-60"
      >
        {busy ? <LoaderCircle aria-hidden size={18} className="animate-spin" /> : <Lock aria-hidden size={18} />}
        {busy ? strings.redirecting : strings.pay}
      </button>
    </form>
  );
}
