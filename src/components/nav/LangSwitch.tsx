import Link from "next/link";

import { LANGS, type Lang } from "@/shared/i18n/locales";
import { LANG_NATIVE_NAME, LANG_SHORT, t } from "@/shared/i18n/ui";

/**
 * Three always-visible segmented buttons. `paths` maps each language to the equivalent page
 * (same path by default; a parent page when the subject does not exist in that medium).
 */
export function LangSwitch({ lang, paths }: { lang: Lang; paths: Record<Lang, string> }) {
  return (
    <nav aria-label={t(lang, "language")} className="flex shrink-0 overflow-hidden rounded-[10px] border border-line bg-card">
      {LANGS.map((l) => {
        const active = l === lang;
        return (
          <Link
            key={l}
            href={paths[l]}
            hrefLang={l}
            lang={l}
            aria-label={LANG_NATIVE_NAME[l]}
            aria-current={active ? "true" : undefined}
            className={`grid min-h-11 min-w-10 place-items-center px-2.5 text-sm font-semibold ${
              active ? "bg-ink text-white" : "text-ink-2"
            }`}
          >
            {LANG_SHORT[l]}
          </Link>
        );
      })}
    </nav>
  );
}
