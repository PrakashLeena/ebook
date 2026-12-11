"use client";

import { BookOpenCheck, type LucideIcon, PlayCircle, Timer, Zap } from "lucide-react";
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

/**
 * The three quick buttons (docs/20 U5): same box everywhere: icon (+ Premium pill) over a
 * centred label of up to two lines, so the longest Tamil word ("காணொளிகள்") always fits whole
 * (font steps 10/11/12px at 350/375px, measured per language).
 * The pill is in the flow (never on the border) and never catches clicks.
 */
const QUICK =
  "shortcut flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 text-center text-[10px] min-[350px]:text-[11px] min-[375px]:text-xs font-bold leading-tight shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function QuickShortcut({ href, lang, Icon, label, tone, premium = false, onClick }: {
  href: string;
  lang: Lang;
  Icon: LucideIcon;
  label: string;
  tone: "paid" | "practice";
  premium?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const colours = tone === "paid" ? "border-paid/45 bg-paid/10 hover:border-paid/70" : "border-practice/45 bg-practice/10 hover:border-practice/70";
  return (
    <Link href={href} prefetch={false} onClick={onClick} className={`${QUICK} ${colours} text-ink`}>
      <span className="flex items-center justify-center gap-1">
        <Icon aria-hidden size={14} className={`shortcut-icon shrink-0 ${tone === "paid" ? "text-paid" : "text-practice"}`} />
        {premium ? (
          <span data-shortcut-badge className="pointer-events-none rounded-full bg-paid px-1.5 text-[9px] leading-3.5 font-bold whitespace-nowrap text-white">
            {t(lang, "premiumTag")}
          </span>
        ) : null}
      </span>
      <span data-shortcut-label className="min-w-0 text-balance break-words">
        {label}
      </span>
    </Link>
  );
}

/** Where each quick button goes inside a medium (also used by the root page, docs/20 U6). */
export const quickHref = (lang: Lang, kind: QuickKind) =>
  kind === "books" ? `/${lang}/elaborations?type=notes` : kind === "videos" ? `/${lang}/elaborations?type=video` : `/${lang}/practice`;
export type QuickKind = "books" | "videos" | "practice";

const QUICK_ICON: Record<QuickKind, LucideIcon> = { books: BookOpenCheck, videos: PlayCircle, practice: Timer };
const QUICK_LABEL: Record<QuickKind, "elabHubBooks" | "elabHubVideos" | "sectionPractice"> = { books: "elabHubBooks", videos: "elabHubVideos", practice: "sectionPractice" };

function LocalizedQuick({ lang, kind }: { lang: Lang; kind: QuickKind }) {
  return (
    <QuickShortcut
      href={quickHref(lang, kind)}
      lang={lang}
      Icon={QUICK_ICON[kind]}
      label={t(lang, QUICK_LABEL[kind])}
      tone={kind === "practice" ? "practice" : "paid"}
      premium={kind !== "practice"}
    />
  );
}

/**
 * Language-specific shortcut row for the level picker: 5 items — phones 2 + 3 (a 6-track grid:
 * the two past-paper shortcuts span 3, the rest 2), one row of 5 from 640px. Still two rows, so
 * /[lang] stays zero-scroll at 360×640.
 */
export function LocalizedPastPaperShortcuts({ lang }: { lang: Lang }) {
  return (
    <nav
      aria-label={t(lang, "pastPapers")}
      className="shortcuts-5 mx-auto grid w-full max-w-[440px] grid-cols-6 gap-2 sm:max-w-[1040px] sm:grid-cols-5"
    >
      {LEVELS.map((level) => (
        <PaperShortcutLink key={level} lang={lang} level={level} />
      ))}
      <LocalizedQuick lang={lang} kind="books" />
      <LocalizedQuick lang={lang} kind="videos" />
      <LocalizedQuick lang={lang} kind="practice" />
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
