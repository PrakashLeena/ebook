import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { BackButton } from "./BackButton";
import { Wordmark } from "./Hero";
import { LangSwitch } from "./LangSwitch";

type HeaderProps =
  | { lang?: undefined; backHref?: undefined; langPaths?: undefined; brand?: boolean }
  | { lang: Lang; backHref?: string; langPaths: Record<Lang, string>; brand?: boolean };

/**
 * 56px sticky header: [←] e-book [த|EN|සි]. Back + switch are hidden on "/".
 * `brand={false}` on screens whose hero strip already shows the wordmark.
 */
export function Header({ lang, backHref, langPaths, brand = true }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-paper/85 px-3 backdrop-blur-md">
      {lang && backHref ? <BackButton href={backHref} label={t(lang, "back")} /> : null}
      {brand ? (
        <Link href={lang ? `/${lang}` : "/"} className="flex-1 text-lg">
          <Wordmark />
        </Link>
      ) : (
        <span className="flex-1" />
      )}
      {lang && langPaths ? <LangSwitch lang={lang} paths={langPaths} /> : null}
    </header>
  );
}
