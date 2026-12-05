import Image from "next/image";
import Link from "next/link";

import { siteConfig } from "@/config/site";
import { LEGAL_CONTACT } from "@/content/legal";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

const links = (lang: Lang) =>
  [
    { href: `/${lang}/contact`, label: t(lang, "contactUs") },
    { href: `/${lang}/terms`, label: t(lang, "terms") },
    { href: `/${lang}/privacy`, label: t(lang, "privacy") },
    { href: `/${lang}/refund-policy`, label: t(lang, "refundTitle") },
  ] as const;

/** "0701269689" → "+94701269689" for tel: links. */
export const telHref = (phone: string) => `tel:+94${phone.replace(/\D/g, "").replace(/^0/, "")}`;

/** PayHere's official payment-methods banner (hosted by PayHere; img-src allows www.payhere.lk). */
export const PAYHERE_BANNER = { src: "https://www.payhere.lk/downloads/images/payhere_long_banner.png", width: 1122, height: 100 } as const;

/** "Developed by" + the ANNEK logo (16px tall), on the text baseline (docs/11 §5). */
function DevelopedBy({ lang }: { lang: Lang }) {
  return (
    <p className="flex items-baseline justify-center gap-1.5 text-[11px] leading-4 text-paper/85">
      <span lang="en">{t(lang, "developedBy")}</span>
      <a href="https://annek.tech" rel="noopener" aria-label="ANNEK" className="inline-flex self-center rounded-sm hover:opacity-90">
        <Image src="/brand/annek.webp" alt="" width={35} height={16} unoptimized className="h-4 w-auto" />
      </a>
    </p>
  );
}

/** Business name, postal address, phone and email — shown on every page (PayHere / bank review). */
function BusinessLine({ lang, className }: { lang: Lang; className: string }) {
  const { business, address, phone } = LEGAL_CONTACT;
  return (
    <address aria-label={t(lang, "businessDetails")} className={`not-italic ${className}`}>
      <span className="font-semibold">{business}</span>
      <span aria-hidden> · </span>
      <span>{address}</span>
      <span aria-hidden> · </span>
      <a href={telHref(phone)} className="hover:underline" aria-label={`${t(lang, "phoneShort")} ${phone}`}>
        {phone}
      </a>
      <span aria-hidden> · </span>
      <a href={`mailto:${siteConfig.contactEmail}`} className="hover:underline">
        {siteConfig.contactEmail}
      </a>
    </address>
  );
}

/** PayHere's banner inside a white rounded pill, at most 40px tall (docs/11 §4.1). */
export function PayHereBanner({ lang, className = "" }: { lang: Lang; className?: string }) {
  return (
    <span className={`inline-flex h-10 max-w-full items-center rounded-full bg-white px-4 shadow-sm ${className}`}>
      {/* Plain <img>: an external, already-optimized banner — next/image would proxy it through our server. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={PAYHERE_BANNER.src}
        width={PAYHERE_BANNER.width}
        height={PAYHERE_BANNER.height}
        alt={t(lang, "payhereBannerAlt")}
        loading="lazy"
        decoding="async"
        className="h-auto max-h-7 w-auto max-w-full"
      />
    </span>
  );
}

export function MiniFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="shrink-0 bg-ink px-3 py-1 text-center text-paper">
      {/* Wraps to a second line in ta/si (long legal titles) instead of clipping links at 360px. */}
      <nav
        aria-label={t(lang, "footerNavigation")}
        className="flex flex-wrap items-center justify-center gap-x-2 text-[10px] leading-[16px]"
      >
        {links(lang).map((l, i) => (
          <span key={l.href} className="flex items-center gap-1.5 whitespace-nowrap">
            {i > 0 ? <span aria-hidden>·</span> : null}
            {/* 24px-tall tap target (WCAG 2.5.8) around 10px text. */}
            <Link href={l.href} className="inline-flex min-h-6 items-center text-paper/90 hover:underline">
              {l.label}
            </Link>
          </span>
        ))}
      </nav>
      {/* No top padding (docs/13 A3): the links' 24px tap boxes already leave 4px under the text. */}
      <BusinessLine lang={lang} className="mx-auto max-w-xl text-[9px] leading-tight text-paper/90" />
      <p className="mx-auto max-w-xl text-[9px] leading-tight text-paper/85">{t(lang, "notAffiliated")}</p>
      <DevelopedBy lang={lang} />
    </footer>
  );
}

/** Full footer for content pages. `paymentBanner` shows PayHere's banner (store, book, checkout). */
export function Footer({ lang, paymentBanner = false }: { lang: Lang; paymentBanner?: boolean }) {
  return (
    <footer className="mt-8 bg-ink px-4 py-4 text-sm text-paper">
      <div className="mx-auto flex max-w-[1536px] flex-col items-center gap-2 text-center">
        {paymentBanner ? <PayHereBanner lang={lang} /> : null}
        {/* One 8px rhythm between every row (gap-2); wrapped link rows touch, each link a 24px tap box. */}
        <nav aria-label={t(lang, "footerNavigation")} className="flex flex-wrap justify-center gap-x-4">
          {links(lang).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-6 items-center text-paper/90 hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
        <BusinessLine lang={lang} className="max-w-3xl text-xs leading-relaxed text-paper/90" />
        <p className="text-xs text-paper/85">
          © {new Date().getFullYear()} {siteConfig.name}
        </p>
        <p className="max-w-3xl text-xs text-paper/85">{t(lang, "notAffiliated")}</p>
        <DevelopedBy lang={lang} />
      </div>
    </footer>
  );
}
