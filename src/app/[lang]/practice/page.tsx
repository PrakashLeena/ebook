import { Clock, ListChecks, Play, Timer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { EmptyState } from "@/components/resources/EmptyState";
import { getCatalog } from "@/lib/db/queries";
import { getMediumPracticeSets, type PracticeSetSummary } from "@/lib/db/queries/practice";
import { formatClock } from "@/lib/mcq/clock";
import { allLangPaths, pageMetadata } from "@/lib/seo/pageMeta";
import { LEVEL } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { practiceUrl } from "@/shared/mcq";
import { subjectUrl } from "@/shared/urls";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/practice">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  const sets = await getMediumPracticeSets(lang);
  return pageMetadata({
    lang,
    title: t(lang, "sectionPractice"),
    description: t(lang, "practiceHubIntro"),
    path: `/${lang}/practice`,
    langPaths: allLangPaths("/practice"),
    noindex: sets.length === 0,
  });
}

type Group = { level: "al" | "ol"; subjects: { id: string; name: string; href: string; order: number; sets: PracticeSetSummary[] }[] };

/** "/[lang]/practice" — every published MCQ set in this medium: level → subject → year (docs/19 T6). */
export default async function PracticeHubPage({ params }: PageProps<"/[lang]/practice">) {
  const lang: Lang = langParam((await params).lang);
  const [sets, catalog] = await Promise.all([getMediumPracticeSets(lang), getCatalog()]);

  const groups: Group[] = (["al", "ol"] as const)
    .map((level) => {
      const bySubject = new Map<string, PracticeSetSummary[]>();
      for (const s of sets) if (s.level === level) bySubject.set(s.subjectId, [...(bySubject.get(s.subjectId) ?? []), s]);
      const subjects = [...bySubject].flatMap(([id, list]) => {
        const subject = catalog.subjects.find((x) => x.id === id);
        if (!subject) return [];
        const sorted = [...list].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
        return [{ id, name: subject.names[lang], href: `${subjectUrl(lang, subject)}/practice`, order: subject.order, sets: sorted }];
      });
      return { level, subjects: subjects.sort((a, b) => a.order - b.order) };
    })
    .filter((g) => g.subjects.length > 0);

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs("/practice")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "sectionPractice"), href: `/${lang}/practice` },
      ]}
    >
      <header className="mb-4">
        <h1 className="flex items-center gap-2 text-[26px] leading-tight font-extrabold sm:text-[36px]">
          <Timer aria-hidden size={28} className="shrink-0 text-practice" />
          {t(lang, "sectionPractice")}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-2">{t(lang, "practiceHubIntro")}</p>
      </header>

      {groups.length === 0 ? (
        <EmptyState message={t(lang, "practiceHubEmpty")} />
      ) : (
        groups.map((g) => (
          <section key={g.level} aria-labelledby={`practice-${g.level}`} className="mb-6">
            <h2 id={`practice-${g.level}`} className="mb-2 text-lg font-extrabold sm:text-xl">
              {LEVEL[g.level][lang]}
            </h2>
            {g.subjects.map((subject) => (
              <div key={subject.id} className="mb-4">
                <h3 className="mb-2 text-[17px] font-bold">
                  <Link href={subject.href} prefetch={false} className="hover:underline">
                    {subject.name}
                  </Link>
                </h3>
                <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {subject.sets.map((s) => (
                    <li key={s.id} className="practice-set card flex min-h-20 min-w-0 flex-wrap items-center gap-2.5 rounded-2xl p-3">
                      <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-practice text-lg font-extrabold text-white tabular-nums">
                        {s.year ?? "—"}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="line-clamp-2 text-sm leading-snug font-bold wrap-anywhere">{s.title[lang]}</span>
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
                      <Link
                        href={practiceUrl(s.medium, s.slug)}
                        prefetch={false}
                        aria-label={`${t(lang, "practiceStart")}: ${s.title[lang]}`}
                        className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-practice px-3.5 text-sm font-bold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        <Play aria-hidden size={15} />
                        {t(lang, "practiceStart")}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}
    </PageShell>
  );
}
