"use client";

import { Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";

import { LANGS, type Lang } from "@/shared/i18n/locales";
import { LANG_NATIVE_NAME, t } from "@/shared/i18n/ui";

const LEVELS = ["al", "ol"] as const;
type ShortcutLevel = (typeof LEVELS)[number];

const labelKey: Record<ShortcutLevel, "alPastPapers" | "olPastPapers"> = {
  al: "alPastPapers",
  ol: "olPastPapers",
};

function PaperShortcutLink({ lang, level }: { lang: Lang; level: ShortcutLevel }) {
  return (
    <Link
      href={`/${lang}/${level}/past-papers`}
      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-card/90 px-2.5 text-xs font-bold text-ink shadow-sm hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <Zap aria-hidden size={14} className="shrink-0 text-paid" />
      <span>{t(lang, labelKey[level])}</span>
    </Link>
  );
}

/** Language-specific shortcut row for the level picker. */
export function LocalizedPastPaperShortcuts({ lang }: { lang: Lang }) {
  return (
    <nav aria-label={t(lang, "pastPapers")} className="mx-auto grid w-full max-w-[440px] grid-cols-2 gap-2 sm:max-w-[1040px]">
      {LEVELS.map((level) => (
        <PaperShortcutLink key={level} lang={lang} level={level} />
      ))}
    </nav>
  );
}

/**
 * Root shortcuts remember the last visited language without making the home page dynamic.
 * With no saved medium, the selected shortcut expands into an inline three-language picker.
 */
export function HomePastPaperShortcuts() {
  const router = useRouter();
  const [choosing, setChoosing] = useState<ShortcutLevel | null>(null);

  function chooseLevel(event: MouseEvent<HTMLAnchorElement>, level: ShortcutLevel) {
    const saved = document.cookie.match(/(?:^|;\s*)ebook_lang=(ta|en|si)(?:;|$)/)?.[1] as Lang | undefined;
    if (saved) {
      event.preventDefault();
      router.push(`/${saved}/${level}/past-papers`);
      return;
    }
    event.preventDefault();
    setChoosing(level);
  }

  return (
    <nav aria-label={t("en", "pastPapers")} className="mx-auto w-full max-w-[440px] sm:max-w-[1040px]">
      {choosing ? (
        <div className="grid min-h-11 grid-cols-3 gap-2" aria-label={t("en", "chooseMediumShort")}>
          {LANGS.map((lang) => (
            <Link
              key={lang}
              href={`/${lang}/${choosing}/past-papers`}
              className="flex min-h-11 items-center justify-center rounded-xl border border-ink/15 bg-card/90 px-2 text-sm font-bold shadow-sm hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {LANG_NATIVE_NAME[lang]}
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid min-h-11 grid-cols-2 gap-2">
          {LEVELS.map((level) => (
            <Link
              key={level}
              href={`/en/${level}/past-papers`}
              onClick={(event) => chooseLevel(event, level)}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-card/90 px-2.5 text-xs font-bold text-ink shadow-sm hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Zap aria-hidden size={14} className="shrink-0 text-paid" />
              <span>{t("en", labelKey[level])}</span>
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}
