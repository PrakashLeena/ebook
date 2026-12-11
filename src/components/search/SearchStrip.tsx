import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { GlobalSearch, type SearchLabels } from "./GlobalSearch";

export const searchLabels = (lang: Lang): SearchLabels => ({
  placeholder: t(lang, "searchPlaceholder"),
  label: t(lang, "searchLabel"),
  groups: { p: t(lang, "searchGroupPapers"), e: t(lang, "searchGroupElaborations"), b: t(lang, "searchGroupBooks"), s: t(lang, "searchGroupSubjects") },
  seeAll: t(lang, "searchSeeAll"),
  noResults: t(lang, "searchNoResults"),
  recent: t(lang, "searchRecent"),
  loading: t(lang, "searchLoading"),
  clear: t(lang, "searchClear"),
  free: t(lang, "free"),
});

/** Phones / tablets (< 1024px): the 44px search field directly under the header (docs/16 N1). */
export function SearchStrip({ lang }: { lang: Lang }) {
  return (
    <div className="search-strip mx-auto w-full max-w-[1536px] shrink-0 px-4 pt-2 lg:hidden">
      <GlobalSearch lang={lang} variant="strip" labels={searchLabels(lang)} />
    </div>
  );
}

/** Desktop (≥ 1024px): the compact field inside the header bar. */
export function HeaderSearch({ lang }: { lang: Lang }) {
  return (
    <div className="hidden shrink-0 lg:block">
      <GlobalSearch lang={lang} variant="header" labels={searchLabels(lang)} />
    </div>
  );
}

/** The root page "/" (docs/20 U6): English labels, any medium; the list opens upward (zero-scroll page). */
export function HomeSearch() {
  return (
    <div className="mx-auto w-full max-w-[440px] sm:max-w-[1040px]">
      <GlobalSearch lang="all" variant="strip" panelUp labels={searchLabels("en")} />
    </div>
  );
}
