import Image from "next/image";
import Link from "next/link";

import { siteConfig } from "@/config/site";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

const links = (lang: Lang) =>
  [
    { href: `/${lang}/contact`, label: t(lang, "contactUs") },
    { href: `/${lang}/terms`, label: t(lang, "terms") },
    { href: `/${lang}/privacy`, label: t(lang, "privacy") },
    { href: `/${lang}/refund-policy`, label: t(lang, "refundTitle") },
  ] as const;

function DevelopedBy({ lang }: { lang: Lang }) {
  return (
    <a
      href="https://annek.tech"
      rel="noopener"
      className="inline-flex min-h-8 items-center justify-center gap-2 text-xs font-semibold text-paper hover:underline"
    >
      <span>{t(lang, "developedBy")}</span>
      <Image src="/brand/annek.webp" alt="ANNEK" width={68} height={32} unoptimized className="h-8 w-auto" />
    </a>
  );
}

export function MiniFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="shrink-0 bg-ink px-3 py-1 text-center text-paper">
      <nav aria-label={t(lang, "footerNavigation")} className="flex h-5 items-center justify-center gap-x-2 text-[10px]">
        {links(lang).map((l, i) => (
          <span key={l.href} className="flex items-center gap-1.5 whitespace-nowrap">
            {i > 0 ? <span aria-hidden>·</span> : null}
            <Link href={l.href} className="text-paper/90 hover:underline">
              {l.label}
            </Link>
          </span>
        ))}
      </nav>
      <p className="mx-auto max-w-xl text-[9px] leading-tight text-paper/85">{t(lang, "notAffiliated")}</p>
      <DevelopedBy lang={lang} />
    </footer>
  );
}

/** Full footer for content pages. */
export function Footer({ lang }: { lang: Lang }) {
  return (
    <footer className="mt-10 bg-ink px-4 py-5 text-sm text-paper">
      <div className="mx-auto flex max-w-[1536px] flex-col items-center gap-3 text-center">
        <nav aria-label={t(lang, "footerNavigation")} className="flex flex-wrap gap-x-4 gap-y-2">
          {links(lang).map((l) => (
            <Link key={l.href} href={l.href} className="text-paper/90 hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
        <p>
          <a href={`mailto:${siteConfig.contactEmail}`} className="hover:underline">
            {siteConfig.contactEmail}
          </a>
          <span aria-hidden> · </span>© {new Date().getFullYear()} {siteConfig.name}
        </p>
        <p className="max-w-3xl text-xs text-paper/85">{t(lang, "notAffiliated")}</p>
        <DevelopedBy lang={lang} />
      </div>
    </footer>
  );
}
