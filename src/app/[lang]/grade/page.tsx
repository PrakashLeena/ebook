import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";


import { GradeTile } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { GRADES } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/grade">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleGrades", { medium: medium(lang) }),
    description: tf(lang, "seoDescGrades", { medium: medium(lang) }),
    path: `/${lang}/grade`,
    langPaths: allLangPaths("/grade"),
    keywords: levelKeywords(lang, "grade"),
    level: "grade",
  });
}

/** "/[lang]/grade" — 2-column tiles (10 centred) on phones; one row of 5 on ≥ sm. Zero-scroll. */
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
      <ChoiceGrid layout="tiles">
        {GRADES.map((grade, i) => (
          <GradeTile key={grade} index={i} href={`/${lang}/grade/${grade}`} title={grade} subtitle={t(lang, "grade")} />
        ))}
      </ChoiceGrid>
    </ZeroScrollShell>
  );
}
