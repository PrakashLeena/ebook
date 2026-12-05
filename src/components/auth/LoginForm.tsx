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

/** sessionStorage key: the Sign up answers, saved to the profile once auth completes (/[lang]/login/complete). */
export const SIGNUP_STORAGE_KEY = "slb_signup";

export type SignupProfile = { name: string; preferredMedium: "ta" | "en" | "si"; level?: "al" | "ol" | "grade"; grade?: number; stream?: string };

/** Sign up tab (docs/13 B4): extra fields shown above the usual Google / email-code sign-in. */
export type SignupOptions = {
  initialMedium: "ta" | "en" | "si";
  mediums: { value: "ta" | "en" | "si"; label: string }[];
  levels: { value: "al" | "ol" | "grade"; label: string }[];
  grades: { value: number; label: string }[];
  streams: { value: string; label: string }[];
  strings: { fullName: string; medium: string; studyingFor: string; gradeOptional: string; streamOptional: string; nameRequired: string };
};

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
 * Shared student/admin sign-in form. The admin page marks its OTP audience explicitly; the
 * server applies the allow-list there. Student OTP sends are independently Turnstile/rate limited.
 */
export function LoginForm({
  next,
  lang,
  audience = "student",
  googleEnabled,
  siteKey,
  strings,
  initialError = null,
  signup,
}: {
  next: string;
  lang: string;
  audience?: "admin" | "student";
  googleEnabled: boolean;
  siteKey: string | undefined;
  strings: LoginStrings;
  initialError?: string | null;
  /** Present on the Sign up tab: ask name / medium / level first, save them after auth. */
  signup?: SignupOptions;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [profile, setProfile] = useState<SignupProfile>({ name: "", preferredMedium: signup?.initialMedium ?? "en" });

  /** Sign up: check the name, keep the answers for after auth, and send auth back via /login/complete. */
  function signupTarget(): string | null {
    if (!signup) return next;
    if (!profile.name.trim()) {
      setError(signup.strings.nameRequired);
      return null;
    }
    try {
      sessionStorage.setItem(SIGNUP_STORAGE_KEY, JSON.stringify({ ...profile, name: profile.name.trim() }));
    } catch {
      /* storage blocked: the account is still created, the profile can be filled in later */
    }
    return `/${lang}/login/complete?next=${encodeURIComponent(next)}`;
  }

  const errorFor = (status: number, fallback: string) =>
    status === 429 ? strings.tooManyRequests : status === 403 ? strings.verifyHuman : fallback;

  async function google() {
    setError(null);
    const target = signupTarget();
    if (!target) return;
    setBusy(true);
    const { res, data } = await postJson("/api/auth/sign-in/social", {
      provider: "google",
      callbackURL: target,
      errorCallbackURL: `/${lang}/login?error=denied`,
    });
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
    if (signup && !profile.name.trim()) return setError(signup.strings.nameRequired);
    if (!EMAIL_RE.test(value)) return setError(strings.invalidEmail);
    if (!token) return setError(strings.verifyHuman);
    setBusy(true);
    setError(null);
    const { res } = await postJson(
      "/api/auth/email-otp/send-verification-otp",
      { email: value, type: "sign-in" },
      { [TURNSTILE_HEADER]: token, ...(audience === "admin" ? { "X-Auth-Audience": "admin" } : {}) },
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
      window.location.href = signupTarget() ?? next; // full load so server components see the new cookie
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
          {signup ? (
            <fieldset className="flex flex-col gap-3 rounded-[12px] border border-line bg-card p-3">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {signup.strings.fullName}
                <input
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={profile.name}
                  onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                  className={input}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                  {signup.strings.medium}
                  <select
                    value={profile.preferredMedium}
                    onChange={(e) => setProfile((p) => ({ ...p, preferredMedium: e.target.value as SignupProfile["preferredMedium"] }))}
                    className={input}
                  >
                    {signup.mediums.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
                  {signup.strings.studyingFor}
                  <select
                    value={profile.level ?? ""}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, level: (e.target.value || undefined) as SignupProfile["level"], grade: undefined, stream: undefined }))
                    }
                    className={input}
                  >
                    <option value="">—</option>
                    {signup.levels.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {profile.level === "grade" ? (
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                  {signup.strings.gradeOptional}
                  <select
                    value={profile.grade ?? ""}
                    onChange={(e) => setProfile((p) => ({ ...p, grade: e.target.value ? Number(e.target.value) : undefined }))}
                    className={input}
                  >
                    <option value="">—</option>
                    {signup.grades.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {profile.level === "al" ? (
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                  {signup.strings.streamOptional}
                  <select
                    value={profile.stream ?? ""}
                    onChange={(e) => setProfile((p) => ({ ...p, stream: e.target.value || undefined }))}
                    className={input}
                  >
                    <option value="">—</option>
                    {signup.streams.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </fieldset>
          ) : null}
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
