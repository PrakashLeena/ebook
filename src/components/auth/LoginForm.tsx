"use client";

import { Mail } from "lucide-react";
import { useState } from "react";

import { Turnstile } from "@/components/ui/Turnstile";
import { TURNSTILE_HEADER } from "@/lib/security/turnstile-keys";

export type LoginStrings = {
  continueWithGoogle: string;
  or: string;
  emailLabel: string;
  emailMeCode: string;
  codeSentTo: string; // contains {email}
  codeLabel: string;
  login: string;
  useDifferentEmail: string;
  invalidEmail: string;
  invalidCode: string;
  tooManyRequests: string;
  verifyHuman: string;
  errorGeneric: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  return { res, data: data as { url?: string; code?: string; message?: string } | null };
}

/**
 * Admin login only (/admin/login — public users never log in). Two big options: Continue with
 * Google, or Email me a code (OTP). The server allows only ADMIN_EMAILS and answers every other
 * email with the same generic response, so the "code sent" text never confirms an address.
 * Talks to Better Auth's endpoints with plain fetch (no auth-client bundle). Turnstile is
 * required before an OTP is sent; the server re-checks it.
 */
export function LoginForm({
  next,
  lang,
  googleEnabled,
  siteKey,
  strings,
  initialError = null,
}: {
  next: string;
  lang: string;
  googleEnabled: boolean;
  siteKey: string | undefined;
  strings: LoginStrings;
  initialError?: string | null;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const errorFor = (status: number, fallback: string) =>
    status === 429 ? strings.tooManyRequests : status === 403 ? strings.verifyHuman : fallback;

  async function google() {
    setBusy(true);
    setError(null);
    const { res, data } = await postJson("/api/auth/sign-in/social", { provider: "google", callbackURL: next, errorCallbackURL: "/admin/login?error=denied" });
    if (res.ok && data?.url) {
      window.location.href = data.url;
      return;
    }
    setBusy(false);
    setError(errorFor(res.status, strings.errorGeneric));
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) return setError(strings.invalidEmail);
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const { res } = await postJson(
      "/api/auth/email-otp/send-verification-otp",
      { email: value, type: "sign-in" },
      { [TURNSTILE_HEADER]: token },
    );
    // Tokens are single-use: always get a fresh widget for the next attempt.
    setToken(null);
    setWidgetKey((k) => k + 1);
    setBusy(false);
    if (res.ok) {
      setEmail(value);
      setStep("code");
    } else {
      setError(errorFor(res.status, strings.errorGeneric));
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError(strings.invalidCode);
    setBusy(true);
    setError(null);
    const { res } = await postJson("/api/auth/sign-in/email-otp", { email, otp: code });
    if (res.ok) {
      window.location.href = next; // full load so server components see the new cookie
      return;
    }
    setBusy(false);
    setError(res.status === 429 ? strings.tooManyRequests : strings.invalidCode);
  }

  const button =
    "flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] px-4 font-bold transition-transform duration-150 active:scale-[0.98] disabled:opacity-50";
  const input =
    "min-h-12 w-full rounded-[10px] border border-line bg-card px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-focus";

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="rounded-[10px] border border-margin/30 bg-margin/5 px-3 py-2 text-sm text-margin">
          {error}
        </p>
      ) : null}

      {step === "email" ? (
        <>
          {googleEnabled ? (
            <>
              <button type="button" onClick={google} disabled={busy} className={`${button} border border-line bg-card text-ink`}>
                <svg aria-hidden viewBox="0 0 24 24" className="size-5">
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7Z" />
                  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
                  <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
                  <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9Z" />
                </svg>
                {strings.continueWithGoogle}
              </button>
              <p className="text-center text-sm text-ink-2">{strings.or}</p>
            </>
          ) : null}

          <form onSubmit={sendCode} className="flex flex-col gap-3" noValidate>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {strings.emailLabel}
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={input}
              />
            </label>
            {siteKey ? <Turnstile key={widgetKey} siteKey={siteKey} action="login" lang={lang} onToken={setToken} /> : null}
            <button type="submit" disabled={busy || !token} className={`${button} bg-ink text-white`}>
              <Mail aria-hidden size={18} />
              {strings.emailMeCode}
            </button>
          </form>
        </>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3" noValidate>
          <p className="text-sm text-ink-2">{strings.codeSentTo.replace("{email}", email)}</p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {strings.codeLabel}
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${input} text-center text-2xl tracking-[0.4em]`}
            />
          </label>
          <button type="submit" disabled={busy || code.length !== 6} className={`${button} bg-ink text-white`}>
            {strings.login}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setCode("");
              setError(null);
            }}
            className="min-h-11 text-sm font-semibold text-ink-2 underline"
          >
            {strings.useDifferentEmail}
          </button>
        </form>
      )}
    </div>
  );
}
