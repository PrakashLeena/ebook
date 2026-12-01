import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/LoginForm";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { getSession } from "@/lib/auth/session";
import { googleEnabled } from "@/lib/auth/auth";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "studentLoginTitle"), robots: { index: false, follow: false } };
}

export default async function StudentLoginPage({ params, searchParams }: PageProps<"/[lang]/login">) {
  const lang = langParam((await params).lang);
  const query = await searchParams;
  const session = await getSession();
  const requested = Array.isArray(query.next) ? query.next[0] : query.next;
  const next = requested?.startsWith(`/${lang}/`) && !requested.startsWith("//") ? requested : `/${lang}/account`;
  if (session) redirect(next);
  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/login")} crumbs={[]}>
      <main className="mx-auto grid max-w-md gap-4 py-6">
        <h1 className="text-2xl font-extrabold">{t(lang, "studentLoginTitle")}</h1>
        <p className="text-sm text-ink-2">{t(lang, "studentLoginHint")}</p>
        <LoginForm
          next={next}
          lang={lang}
          googleEnabled={googleEnabled()}
          siteKey={turnstileSiteKey()}
          strings={{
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
          }}
        />
      </main>
    </PageShell>
  );
}
