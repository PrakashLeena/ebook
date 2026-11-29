import { BookOpenText, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ChoiceCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { LEVEL_ICON } from "@/components/ui/icons";
import { LEVEL } from "@/lib/i18n/dictionary";
import { type Lang, LEVELS } from "@/lib/i18n/locales";
import { t, type UiKey } from "@/lib/i18n/ui";

import { langParam } from "./params";

export const revalidate = 3600;

const HINT: Record<(typeof LEVELS)[number], UiKey> = { al: "levelHintAl", ol: "levelHintOl", grade: "levelHintGrade" };

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "chooseLevel") };
}

/** "/[lang]" — level selector (A/L · O/L · Grades 6–10) + slim store row. Zero-scroll. */
export default async function LevelPage({ params }: PageProps<"/[lang]">) {
  const lang: Lang = langParam((await params).lang);

  return (
    <ZeroScrollShell
      lang={lang}
      backHref="/"
      langPaths={samePathAllLangs("")}
      below={
        <Link
          href={`/${lang}/books`}
          className="mx-3 mb-1.5 flex min-h-11 shrink-0 items-center justify-between rounded-xl border border-dashed border-line bg-card px-3.5 text-sm font-semibold sm:mx-auto sm:w-full sm:max-w-[936px]"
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
      <ChoiceGrid rows={3}>
        {LEVELS.map((level) => {
          const Icon = LEVEL_ICON[level];
          return (
            <ChoiceCard
              key={level}
              href={`/${lang}/${level}`}
              tint={level}
              icon={<Icon size={22} />}
              title={LEVEL[level][lang]}
              subtitle={t(lang, HINT[level])}
            />
          );
        })}
      </ChoiceGrid>
    </ZeroScrollShell>
  );
}
