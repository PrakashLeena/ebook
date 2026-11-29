import Link from "next/link";

import { siteConfig } from "@/config/site";
import type { Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

import { BackButton } from "./BackButton";
import { LangSwitch } from "./LangSwitch";

type HeaderProps =
  | { lang?: undefined; backHref?: undefined; langPaths?: undefined }
  | { lang: Lang; backHref?: string; langPaths: Record<Lang, string> };

/** 56px sticky header: [←] e-book [த|EN|සි]. Back + switch are hidden on "/". */
export function Header({ lang, backHref, langPaths }: HeaderProps) {
  const [first, ...rest] = siteConfig.name.split("-");
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-paper px-3">
      {lang && backHref ? <BackButton href={backHref} label={t(lang, "back")} /> : null}
      <Link href={lang ? `/${lang}` : "/"} className="flex-1 text-lg font-extrabold tracking-tight text-ink">
        {first}
        {rest.length > 0 ? (
          <>
            <span className="text-margin">-</span>
            {rest.join("-")}
          </>
        ) : null}
      </Link>
      {lang && langPaths ? <LangSwitch lang={lang} paths={langPaths} /> : null}
    </header>
  );
}
