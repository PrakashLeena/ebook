import { Mail } from "lucide-react";
import type { Metadata } from "next";

import { ContactForm } from "@/components/contact/ContactForm";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { siteConfig } from "@/config/site";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "contactUs") };
}

export default async function ContactPage({ params }: PageProps<"/[lang]/contact">) {
  const lang = langParam((await params).lang);
  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs("/contact")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "contactUs"), href: `/${lang}/contact` },
      ]}
    >
      <div className="mx-auto max-w-md">
        <h1 className="mb-1 text-[22px] font-extrabold">{t(lang, "contactUs")}</h1>
        <p className="mb-2 text-sm text-ink-2">{t(lang, "contactIntro")}</p>
        <p className="mb-5 flex items-center gap-2 text-sm">
          <Mail aria-hidden size={16} />
          <a href={`mailto:${siteConfig.contactEmail}`} className="font-semibold underline">
            {siteConfig.contactEmail}
          </a>
        </p>
        <ContactForm
          lang={lang}
          siteKey={turnstileSiteKey()}
          strings={{
            yourName: t(lang, "yourName"),
            emailLabel: t(lang, "emailLabel"),
            message: t(lang, "message"),
            send: t(lang, "send"),
            messageSent: t(lang, "messageSent"),
            invalidEmail: t(lang, "invalidEmail"),
            tooManyRequests: t(lang, "tooManyRequests"),
            verifyHuman: t(lang, "verifyHuman"),
            errorGeneric: t(lang, "errorGeneric"),
          }}
        />
      </div>
    </PageShell>
  );
}
