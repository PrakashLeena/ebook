import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/LoginForm";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { getSession } from "@/lib/auth/session";
import { googleEnabled } from "@/lib/auth/auth";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL, STREAM } from "@/shared/i18n/dictionary";
import { GRADES, LANGS, LEVELS, STREAMS } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "studentLoginTitle"), robots: { index: false, follow: false } };
}

/**
 * Student Sign in | Sign up (docs/13 B4, docs/14 R2). Same mechanisms on both tabs (Google or an
 * email one-time code; the first sign-in creates the account). Sign up also asks for the name,
 * medium (preselected from the URL) and level, saved to the profile right after auth.
 */
export default async function StudentLoginPage({ params, searchParams }: PageProps<"/[lang]/login">) {
  const lang = langParam((await params).lang);
  const query = await searchParams;
  const session = await getSession();
  const requested = Array.isArray(query.next) ? query.next[0] : query.next;
  const next = requested?.startsWith(`/${lang}/`) && !requested.startsWith("//") ? requested : `/${lang}/account`;
  if (session) redirect(next);
  const mode = (Array.isArray(query.mode) ? query.mode[0] : query.mode) === "signup" ? "signup" : "signin";
  const tabHref = (m: "signin" | "signup") => `/${lang}/login?${new URLSearchParams({ ...(m === "signup" ? { mode: "signup" } : {}), next }).toString()}`;
  const tabs = [
    { key: "signin" as const, label: t(lang, "signInTab") },
    { key: "signup" as const, label: t(lang, "signUpTab") },
  ];

  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/login")} crumbs={[]}>
      <main className="mx-auto grid max-w-md gap-4 py-6">
        <nav aria-label={t(lang, "authTabs")} className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1">
          {tabs.map((tab) => {
            const on = tab.key === mode;
            return (
              <Link
                key={tab.key}
                href={tabHref(tab.key)}
                replace
                prefetch={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center justify-center rounded-xl text-[15px] font-bold ${on ? "btn-primary" : "text-ink-2 hover:text-ink"}`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
        <h1 className="text-2xl font-extrabold">{t(lang, mode === "signup" ? "signUpTitle" : "studentLoginTitle")}</h1>
        <p className="text-sm text-ink-2">{t(lang, mode === "signup" ? "signUpHint" : "studentLoginHint")}</p>
        {mode === "signin" ? <p className="-mt-2 text-sm text-ink-2">{t(lang, "firstSignInNote")}</p> : null}
        <LoginForm
          key={mode}
          next={next}
          lang={lang}
          googleEnabled={googleEnabled()}
          siteKey={turnstileSiteKey()}
          signup={
            mode === "signup"
              ? {
                  initialMedium: lang,
                  mediums: LANGS.map((l) => ({ value: l, label: MEDIUM_LABEL[l][lang] })),
                  levels: LEVELS.map((l) => ({ value: l, label: LEVEL_SHORT[l][lang] })),
                  grades: GRADES.map((g) => ({ value: g, label: GRADE_LABEL(g)[lang] })),
                  streams: STREAMS.map((s) => ({ value: s, label: STREAM[s][lang] })),
                  strings: {
                    fullName: t(lang, "fullNameLabel"),
                    medium: t(lang, "mediumLabel"),
                    studyingFor: t(lang, "studyingFor"),
                    gradeOptional: t(lang, "gradeOptional"),
                    streamOptional: t(lang, "streamOptional"),
                    nameRequired: t(lang, "nameRequired"),
                  },
                }
              : undefined
          }
          strings={{
            continueWithGoogle: t(lang, "continueWithGoogle"),
            or: t(lang, "or"),
            emailLabel: t(lang, "emailLabel"),
            emailMeCode: t(lang, "emailMeCode"),
            codeSentTo: t(lang, "codeSentTo"),
            codeLabel: t(lang, "codeLabel"),
            login: t(lang, mode === "signup" ? "signUpTab" : "login"),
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
