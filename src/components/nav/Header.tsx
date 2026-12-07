import Link from "next/link";

import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { ProfileMenu } from "@/components/account/ProfileMenu";
import { HeaderSearch } from "@/components/search/SearchStrip";

import { BackButton } from "./BackButton";
import { HeaderLogo } from "./Hero";
import { LangSwitch } from "./LangSwitch";

type HeaderProps =
  | { lang?: undefined; backHref?: undefined; langPaths?: undefined }
  | { lang: Lang; backHref?: string; langPaths: Record<Lang, string> };

/**
 * One sticky header bar on every page (docs/11 §2), inside the same container as the content
 * (max 1536px, px-4 / lg:px-8) so the logo lines up with the page and clears the margin line:
 *   [←] [SL Book logo] │ tagline (md+)   [search (lg+)]   [Sign in | profile] [த|EN|සි]
 * Below lg the search field is a strip under the header (SearchStrip, docs/16 N1).
 * The combined logo (illustration + wordmark) at every width (HeaderLogo, docs/13 A1).
 * Back and the language switch are absent on "/" (no `lang`).
 */
export function Header({ lang, backHref, langPaths }: HeaderProps) {
  const taglineLang = lang ?? "en";
  return (
    <header className="site-header sticky top-0 z-20 shrink-0 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[1536px] items-center gap-2 px-4 lg:h-16 lg:px-8">
        {lang && backHref ? <BackButton href={backHref} label={t(lang, "back")} /> : null}
        <Link href={lang ? `/${lang}` : "/"} className="flex min-w-0 flex-1 items-center gap-3">
          <HeaderLogo />
          <span aria-hidden className="hidden h-7 w-px shrink-0 bg-line md:block" />
          <span lang={taglineLang} className="hidden min-w-0 truncate text-[15px] leading-tight font-semibold text-ink-2 md:block lg:text-base">
            {t(taglineLang, "heroTagline")}
          </span>
        </Link>
        {lang ? <HeaderSearch lang={lang} /> : null}
        {lang ? (
          <ProfileMenu
            lang={lang}
            labels={{
              signIn: t(lang, "navSignIn"),
              menu: t(lang, "profileMenu"),
              library: t(lang, "myLibrary"),
              saved: t(lang, "navSaved"),
              account: t(lang, "accountTitle"),
              signOut: t(lang, "navSignOut"),
            }}
          />
        ) : null}
        {lang && langPaths ? <LangSwitch lang={lang} paths={langPaths} /> : null}
      </div>
    </header>
  );
}
