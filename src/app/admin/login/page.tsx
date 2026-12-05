import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { type LoginStrings, LoginForm } from "@/components/auth/LoginForm";
import { googleEnabled } from "@/lib/auth/auth";
import { safeAdminNext } from "@/lib/auth/redirect";
import { getSession } from "@/lib/auth/session";
import { SITE_NAME } from "@/shared/brand";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Admin login", robots: { index: false, follow: false } };

// The admin panel is English-only.
const strings: LoginStrings = {
  continueWithGoogle: t("en", "continueWithGoogle"),
  or: t("en", "or"),
  emailLabel: t("en", "emailLabel"),
  emailMeCode: t("en", "emailMeCode"),
  codeSentTo: t("en", "adminCodeSentTo"),
  codeLabel: t("en", "codeLabel"),
  login: t("en", "login"),
  useDifferentEmail: t("en", "useDifferentEmail"),
  invalidEmail: t("en", "invalidEmail"),
  invalidCode: t("en", "invalidCode"),
  tooManyRequests: t("en", "tooManyRequests"),
  verifyHuman: t("en", "verifyHuman"),
  errorGeneric: t("en", "errorGeneric"),
};

/**
 * "/admin/login?next=/admin/…" — the ONLY login on the site. Google or email OTP, and both are
 * restricted to ADMIN_EMAILS on the server (non-admins get the same generic answer, no OTP).
 */
export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const next = safeAdminNext(Array.isArray(sp.next) ? sp.next[0] : sp.next);
  const reauth = sp.reauth === "1";

  // Already logged in (and not asked to re-authenticate) → go straight on; the panel re-checks the role.
  if (!reauth && (await getSession())) redirect(next);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-1 p-4">
      <h1 className="text-[22px] font-extrabold">{SITE_NAME} Admin</h1>
      <p className="mb-5 text-sm text-ink-2">{t("en", "adminLoginHint")}</p>
      <LoginForm
        next={next}
        lang="en"
        audience="admin"
        googleEnabled={googleEnabled()}
        siteKey={turnstileSiteKey()}
        strings={strings}
        initialError={sp.error ? t("en", "adminLoginDenied") : null}
      />
    </main>
  );
}
