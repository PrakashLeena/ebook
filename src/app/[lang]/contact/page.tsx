import { Building2, Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";

import { ContactForm } from "@/components/contact/ContactForm";
import { allLangPaths, pageMetadata } from "@/lib/seo/pageMeta";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { telHref } from "@/components/ui/Footer";
import { siteConfig } from "@/config/site";
import { LEGAL_CONTACT } from "@/content/legal";
import { t } from "@/shared/i18n/ui";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang, title: t(lang, "contactUs"), description: t(lang, "contactIntro"),
    path: `/${lang}/contact`, langPaths: allLangPaths("/contact"),
  });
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
        <address aria-label={t(lang, "businessDetails")} className="mb-5 grid gap-1.5 text-sm not-italic">
          <p className="flex items-center gap-2 font-semibold">
            <Building2 aria-hidden size={16} />
            {LEGAL_CONTACT.business}
          </p>
          <p className="flex items-center gap-2">
            <MapPin aria-hidden size={16} />
            <span className="sr-only">{t(lang, "addressLabel")}: </span>
            {LEGAL_CONTACT.address}
          </p>
          <p className="flex items-center gap-2">
            <Phone aria-hidden size={16} />
            <span className="sr-only">{t(lang, "phoneShort")}: </span>
            <a href={telHref(LEGAL_CONTACT.phone)} className="font-semibold underline">
              {LEGAL_CONTACT.phone}
            </a>
          </p>
          <p className="flex items-center gap-2">
            <Mail aria-hidden size={16} />
            <span className="sr-only">{t(lang, "emailLabel")}: </span>
            <a href={`mailto:${siteConfig.contactEmail}`} className="font-semibold underline">
              {siteConfig.contactEmail}
            </a>
          </p>
        </address>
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
