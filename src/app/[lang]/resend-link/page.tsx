import type { Metadata } from "next";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { ResendLinkForm } from "@/components/store/ResendLinkForm";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/resend-link">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "resendTitle"), robots: { index: false, follow: false } };
}

/** "/[lang]/resend-link" — lost the email? email + order number + Turnstile → a new link (generic answer). */
export default async function ResendLinkPage({ params }: PageProps<"/[lang]/resend-link">) {
  const lang = langParam((await params).lang);
  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs("/resend-link")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "resendTitle"), href: `/${lang}/resend-link` },
      ]}
    >
      <div className="mx-auto max-w-sm">
        <h1 className="mb-1 text-[22px] font-extrabold">{t(lang, "resendTitle")}</h1>
        <p className="mb-5 text-sm text-ink-2">{t(lang, "resendHint")}</p>
        <ResendLinkForm
          lang={lang}
          siteKey={turnstileSiteKey()}
          strings={{
            emailLabel: t(lang, "emailLabel"),
            orderNumber: t(lang, "orderNumberLabel"),
            send: t(lang, "sendLink"),
            done: t(lang, "resendDone"),
            invalidEmail: t(lang, "invalidEmail"),
            invalidOrderNumber: t(lang, "invalidOrderNumber"),
            tooManyRequests: t(lang, "tooManyRequests"),
            verifyHuman: t(lang, "verifyHuman"),
            errorGeneric: t(lang, "errorGeneric"),
          }}
        />
      </div>
    </PageShell>
  );
}
