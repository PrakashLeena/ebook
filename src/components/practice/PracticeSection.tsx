import { Clock, ListChecks } from "lucide-react";
import Link from "next/link";

import { SectionTabs } from "@/components/resources/SectionTabs";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { collectionPage } from "@/lib/seo/jsonld";
import { EmptyState } from "@/components/resources/EmptyState";
import type { PracticeSetSummary } from "@/lib/db/queries/practice";
import { formatClock } from "@/lib/mcq/clock";
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import type { Lang, Level } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { practiceUrl } from "@/shared/mcq";

/** A subject's MCQ Practice section (docs/18 S5): one big card per set, newest year first. */
export function PracticeSection({
  lang,
  level,
  subjectName,
  papersHref,
  elaborationsHref,
  sectionHref,
  sets,
}: {
  lang: Lang;
  level: Level;
  subjectName: string;
  papersHref: string;
  elaborationsHref: string;
  sectionHref: string;
  sets: PracticeSetSummary[];
}) {
  return (
    <article>
      <header className="mb-2">
        <h1 className="text-[28px] leading-tight font-extrabold sm:text-[40px]">{subjectName} · {t(lang, "sectionPractice")}</h1>
        <JsonLd data={collectionPage(siteConfig.url, {
          name: `${subjectName} · ${t(lang, "sectionPractice")}`, path: sectionHref, lang, level, quizzes: true,
        }, sets.map((s) => ({ name: s.title[lang], path: practiceUrl(lang, s.slug), isFree: true })))} />
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-free-tint px-2 py-0.5 text-free">{MEDIUM_LABEL[lang][lang]}</span>
          <span className="rounded-full bg-ink/8 px-2 py-0.5 text-ink">{LEVEL_SHORT[level][lang]}</span>
        </p>
      </header>
      <SectionTabs lang={lang} active="practice" papersHref={papersHref} elaborationsHref={elaborationsHref} practiceHref={sectionHref} />
      {sets.length === 0 ? (
        <EmptyState message={t(lang, "practiceNoSets")} />
      ) : (
        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {sets.map((s) => (
            <li key={s.id}>
              <Link
                href={practiceUrl(s.medium, s.slug)}
                prefetch={false}
                className="card flex min-h-24 items-center gap-3 rounded-2xl p-3.5 transition-colors duration-150 hover:border-ink/30"
              >
                <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-ink text-xl font-extrabold text-white tabular-nums">{s.year ?? "—"}</span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 text-sm leading-snug font-bold">{s.title[lang]}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-ink-2">
                    <span className="flex items-center gap-1">
                      <ListChecks aria-hidden size={13} />
                      {t(lang, "practiceQuestions").replace("{n}", String(s.questionCount))}
                    </span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Clock aria-hidden size={13} />
                      {formatClock(s.durationSec * 1000)}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
