import type { Metadata } from "next";

import { ChoiceCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { LEVEL_SHORT } from "@/lib/i18n/dictionary";
import { GRADES } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/grade">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: `${LEVEL_SHORT.grade[lang]} · ${t(lang, "chooseGrade")}` };
}

/** "/[lang]/grade" — 6|7, 8|9, 10 (full width) on phones; one row of 5 on ≥ sm. Zero-scroll. */
export default async function GradesPage({ params }: PageProps<"/[lang]/grade">) {
  const lang = langParam((await params).lang);

  return (
    <ZeroScrollShell
      lang={lang}
      backHref={`/${lang}`}
      langPaths={samePathAllLangs("/grade")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
      ]}
    >
      <h1 className="sr-only">{t(lang, "chooseGrade")}</h1>
      <ChoiceGrid rows={3} rowsSm={1} cols="grid-cols-2 sm:grid-cols-5">
        {GRADES.map((grade, i) => (
          <ChoiceCard
            key={grade}
            href={`/${lang}/grade/${grade}`}
            variant="numeral"
            tint="grade"
            title={grade}
            subtitle={t(lang, "grade")}
            className={i === GRADES.length - 1 ? "col-span-2 sm:col-span-1" : ""}
          />
        ))}
      </ChoiceGrid>
    </ZeroScrollShell>
  );
}
