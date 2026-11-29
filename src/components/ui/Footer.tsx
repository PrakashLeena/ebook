import Link from "next/link";

import { siteConfig } from "@/config/site";
import type { Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

const links = (lang: Lang) =>
  [
    { href: `/${lang}/contact`, label: t(lang, "contactUs") },
    { href: `/${lang}/terms`, label: t(lang, "terms") },
    { href: `/${lang}/privacy`, label: t(lang, "privacy") },
  ] as const;

/**
 * Compact footer for the zero-scroll screens: one 24px link row + the not-affiliated line
 * (the level images show the national emblem — docs/09 §A3).
 */
export function MiniFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="shrink-0 px-4 pb-1.5 text-center text-[11px] text-ink-2">
      <nav className="flex h-6 items-center justify-center gap-1.5">
        {links(lang).map((l, i) => (
          <span key={l.href} className="flex items-center gap-1.5 whitespace-nowrap">
            {i > 0 ? <span aria-hidden>·</span> : null}
            <Link href={l.href} className="hover:underline">
              {l.label}
            </Link>
          </span>
        ))}
      </nav>
      <p className="mx-auto max-w-xl text-[10.5px] leading-snug">{t(lang, "notAffiliated")}</p>
    </footer>
  );
}

/** Full footer for content pages. */
export function Footer({ lang }: { lang: Lang }) {
  return (
    <footer className="mt-10 border-t border-line px-4 py-6 text-sm text-ink-2">
      <div className="mx-auto flex max-w-3xl flex-col gap-3">
        <nav className="flex flex-wrap gap-x-4 gap-y-2">
          {[...links(lang), { href: `/${lang}/refund-policy`, label: t(lang, "refundTitle") }].map((l) => (
            <Link key={l.href} href={l.href} className="hover:underline">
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
        <p className="text-xs">{t(lang, "notAffiliated")}</p>
      </div>
    </footer>
  );
}
