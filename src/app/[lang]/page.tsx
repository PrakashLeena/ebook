import { BookOpenText, ChevronRight, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";

import Link from "next/link";
import type { CSSProperties } from "react";

import { LevelCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { LocalizedPastPaperShortcuts } from "@/components/nav/PastPaperShortcuts";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { LEVEL_ICON } from "@/components/ui/icons";
import { hubYears, yearHubPath } from "@/lib/seo/yearHub";
import { LEVEL, LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { type Lang, LEVELS } from "@/shared/i18n/locales";
import { t, tf, type UiKey } from "@/shared/i18n/ui";

import { langParam } from "./params";

export const revalidate = 3600;

const HINT: Record<(typeof LEVELS)[number], UiKey> = { al: "levelHintAl", ol: "levelHintOl", grade: "levelHintGrade" };

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleLang", { medium: medium(lang) }),
    description: tf(lang, "seoDescLang", { medium: medium(lang) }),
    path: `/${lang}`,
    langPaths: allLangPaths(""),
    keywords: levelKeywords(lang),
  });
}

/** "/[lang]" — level selector (A/L · O/L · Grades 6–10) + slim store row. Zero-scroll. */
export default async function LevelPage({ params }: PageProps<"/[lang]">) {
  const lang: Lang = langParam((await params).lang);
  // docs/18 S6: "Latest: 2025 A/L papers" → the newest A/L year hub (from the data, never hard-coded).
  const latest = (await hubYears(lang, { level: "al" }))[0]?.year;
  const row = "card row-lift card-press flex min-h-11 min-w-0 flex-1 items-center justify-between gap-1.5 px-3 text-sm font-semibold";

  return (
    <ZeroScrollShell
      landing
      lang={lang}
      backHref="/"
      langPaths={samePathAllLangs("")}
      below={
        <div className="enter mx-auto mt-2.5 flex w-full max-w-[440px] shrink-0 gap-2 sm:max-w-[1040px]" style={{ "--i": LEVELS.length } as CSSProperties}>
          {latest ? (
            <Link
              href={yearHubPath(lang, { level: "al" }, latest)}
              aria-label={tf(lang, "latestYearPapers", { year: `${latest} ${LEVEL_SHORT.al[lang]}` })}
              className="latest-year-link card row-lift card-press flex min-h-11 shrink-0 items-center gap-1.5 px-3 text-[13px] font-bold whitespace-nowrap"
            >
              <Sparkles aria-hidden size={16} className="text-practice" />
              {latest} {LEVEL_SHORT.al[lang]}
            </Link>
          ) : null}
          <Link href={`/${lang}/books`} className={row}>
            <span className="flex min-w-0 items-center gap-1.5">
              <BookOpenText aria-hidden size={16} className="shrink-0" />
              <span className="min-w-0 truncate">{t(lang, "storeLink")}</span>
            </span>
            <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-2" />
          </Link>
        </div>
      }
    >
      <h1 className="sr-only">{t(lang, "chooseLevel")}</h1>
      <div className="mb-2 w-full shrink-0">
        <LocalizedPastPaperShortcuts lang={lang} />
      </div>
      <ChoiceGrid layout="cards">
        {LEVELS.map((level, i) => {
          const Icon = LEVEL_ICON[level];
          return (
            <LevelCard
              key={level}
              index={i}
              landing
              href={`/${lang}/${level}`}
              level={level}
              icon={<Icon size={18} />}
              title={LEVEL[level][lang]}
              subtitle={t(lang, HINT[level])}
            />
          );
        })}
      </ChoiceGrid>
    </ZeroScrollShell>
  );
}
