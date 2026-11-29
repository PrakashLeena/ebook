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
  download: string;
};

/**
 * Turnstile → POST /api/checkout → the server returns a signed PayHere form → we build a hidden
 * <form method="post"> and submit it (the hash is never computed in the browser).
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
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);

  async function pay() {
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resourceId, lang, turnstileToken: token }),
    });
    const data = (await res.json().catch(() => null)) as
      | { action?: string; fields?: Record<string, string>; error?: string; owned?: boolean; download?: string }
      | null;
    setToken(null);
    setWidgetKey((k) => k + 1); // single-use token

    if (res.ok && data?.action && data.fields) {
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
    if (res.status === 409 && data?.owned && data.download) {
      setDownload(data.download);
      return setError(data.error ?? null);
    }
    setError(res.status === 429 ? strings.tooManyRequests : res.status === 403 ? strings.verifyHuman : (data?.error ?? strings.errorGeneric));
  }

  return (
    <div className="flex flex-col gap-3">
      {siteKey ? <Turnstile key={widgetKey} siteKey={siteKey} action="checkout" lang={lang} onToken={setToken} /> : null}
      {error ? (
        <p role="alert" className="rounded-[10px] border border-margin/30 bg-margin/5 px-3 py-2 text-sm text-margin">
          {error}
        </p>
      ) : null}
      {download ? (
        <a href={download} className="flex min-h-12 items-center justify-center rounded-[10px] bg-free px-4 font-bold text-white">
          {strings.download}
        </a>
      ) : (
        <button
          type="button"
          onClick={pay}
          disabled={busy || !token}
          className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-paid px-4 font-bold text-white disabled:opacity-60"
        >
          {busy ? <LoaderCircle aria-hidden size={18} className="animate-spin" /> : <Lock aria-hidden size={18} />}
          {busy ? strings.redirecting : strings.pay}
        </button>
      )}
    </div>
  );
}
