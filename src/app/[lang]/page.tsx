import { BookOpenText, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";

import Link from "next/link";
import type { CSSProperties } from "react";

import { LevelCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { Hero } from "@/components/nav/Hero";
import { LocalizedPastPaperShortcuts } from "@/components/nav/PastPaperShortcuts";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { LEVEL_ICON } from "@/components/ui/icons";
import { LEVEL } from "@/shared/i18n/dictionary";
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

  return (
    <ZeroScrollShell
      landing
      lang={lang}
      backHref="/"
      langPaths={samePathAllLangs("")}
      hero={<Hero tagline={t(lang, "heroTagline")} />}
      below={
        <Link
          href={`/${lang}/books`}
          className="card row-lift card-press enter mx-auto mt-2.5 flex min-h-11 w-full max-w-[440px] shrink-0 items-center justify-between px-3.5 text-sm font-semibold sm:max-w-[1040px]"
          style={{ "--i": LEVELS.length } as CSSProperties}
        >
          <span className="flex items-center gap-2">
            <BookOpenText aria-hidden size={18} />
            {t(lang, "storeLink")}
          </span>
          <ChevronRight aria-hidden size={18} className="text-ink-2" />
        </Link>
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
