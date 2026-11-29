import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { type LoginStrings, LoginForm } from "@/components/auth/LoginForm";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { googleEnabled } from "@/lib/auth/auth";
import { safeNextPath } from "@/lib/auth/redirect";
import { getSession } from "@/lib/auth/session";
import { type Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "login"), robots: { index: false, follow: false } };
}

const strings = (lang: Lang): LoginStrings => ({
  continueWithGoogle: t(lang, "continueWithGoogle"),
  or: t(lang, "or"),
  emailLabel: t(lang, "emailLabel"),
  emailMeCode: t(lang, "emailMeCode"),
  codeSentTo: t(lang, "codeSentTo"),
  codeLabel: t(lang, "codeLabel"),
  login: t(lang, "login"),
  useDifferentEmail: t(lang, "useDifferentEmail"),
  invalidEmail: t(lang, "invalidEmail"),
  invalidCode: t(lang, "invalidCode"),
  tooManyRequests: t(lang, "tooManyRequests"),
  verifyHuman: t(lang, "verifyHuman"),
  errorGeneric: t(lang, "errorGeneric"),
});

/** "/[lang]/login?next=…" — Google or email OTP; no passwords. */
export default async function LoginPage({ params, searchParams }: PageProps<"/[lang]/login">) {
  const lang = langParam((await params).lang);
  const sp = await searchParams;
  const next = safeNextPath(Array.isArray(sp.next) ? sp.next[0] : sp.next, `/${lang}`);
  const reauth = sp.reauth === "1";

  // Already logged in (and not asked to re-authenticate for /admin) → go straight on.
  if (!reauth && (await getSession())) redirect(next);

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/login${next !== `/${lang}` ? `?next=${encodeURIComponent(next)}` : ""}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "login"), href: `/${lang}/login` },
      ]}
    >
      <div className="mx-auto max-w-sm">
        <h1 className="mb-1 text-[22px] font-extrabold">{t(lang, "login")}</h1>
        <p className="mb-5 text-sm text-ink-2">{t(lang, "loginHint")}</p>
        <LoginForm next={next} lang={lang} googleEnabled={googleEnabled()} siteKey={turnstileSiteKey()} strings={strings(lang)} />
      </div>
    </PageShell>
  );
}
