"use client";

import { BookOpenCheck, PlayCircle, Zap } from "lucide-react";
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

const SHORTCUT =
  "shortcut flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function PaperShortcutLink({ lang, level }: { lang: Lang; level: ShortcutLevel }) {
  return (
    <Link href={`/${lang}/${level}/past-papers`} className={`${SHORTCUT} border-ink/15 bg-card/90 text-ink hover:border-ink/30`}>
      <Zap aria-hidden size={14} className="shortcut-icon shrink-0 text-paid" />
      <span>{t(lang, labelKey[level])}</span>
    </Link>
  );
}

/** docs/16 N2: gold-accent shortcut into the medium-wide Elaborations hub (sign-in gated there). */
function ElabShortcutLink({ lang, kind }: { lang: Lang; kind: "notes" | "video" }) {
  const Icon = kind === "video" ? PlayCircle : BookOpenCheck;
  return (
    <Link
      href={kind === "video" ? `/${lang}/elaborations?type=video` : `/${lang}/elaborations`}
      prefetch={false}
      className={`${SHORTCUT} relative border-paid/45 bg-paid/10 text-ink hover:border-paid/70`}
    >
      <Icon aria-hidden size={14} className="shortcut-icon shrink-0 text-paid" />
      <span>{t(lang, kind === "video" ? "elabHubVideos" : "elabHubBooks")}</span>
      <span className="absolute -top-1.5 right-1.5 rounded-full bg-paid px-1.5 text-[9px] leading-3.5 font-bold text-white">
        {t(lang, "premiumTag")}
      </span>
    </Link>
  );
}

/** Language-specific shortcut row for the level picker: 2×2 on phones, one row of 4 from 640px. */
export function LocalizedPastPaperShortcuts({ lang }: { lang: Lang }) {
  return (
    <nav aria-label={t(lang, "pastPapers")} className="mx-auto grid w-full max-w-[440px] grid-cols-2 gap-2 sm:max-w-[1040px] sm:grid-cols-4">
      {LEVELS.map((level) => (
        <PaperShortcutLink key={level} lang={lang} level={level} />
      ))}
      <ElabShortcutLink lang={lang} kind="notes" />
      <ElabShortcutLink lang={lang} kind="video" />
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
