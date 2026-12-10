import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";


import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SubjectList, SubjectRow, withPapersFirst } from "@/components/resources/SubjectRow";
import { YearChips } from "@/components/resources/YearChips";
import { hubYears, yearHubPath } from "@/lib/seo/yearHub";
import { countsBySubject, getCatalog, getResourceStats, gradeSubjects, yearRangeBySubject } from "@/lib/db/queries";
import { GRADE_LABEL, LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { GRADES } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { gradeParam, langParam } from "../../params";

export const revalidate = 3600;
export const dynamicParams = false; // grades 6–10 only
export const generateStaticParams = () => GRADES.map((grade) => ({ grade: String(grade) }));

export async function generateMetadata({ params }: PageProps<"/[lang]/grade/[grade]">): Promise<Metadata> {
  const p = await params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);
  const subjects = gradeSubjects(await getCatalog(), grade, lang).map((s) => s.names[lang]);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleGrade", { grade, medium: medium(lang) }),
    description: tf(lang, "seoDescGrade", { grade, medium: medium(lang), subjects: subjects.slice(0, 8).join(", ") }),
    path: `/${lang}/grade/${grade}`,
    langPaths: allLangPaths(`/grade/${grade}`),
    keywords: levelKeywords(lang, "grade", (await hubYears(lang, { level: "grade", grade })).map((y) => y.year)),
    level: "grade",
  });
}

/** "/[lang]/grade/[grade]" — subjects taught in this grade (in this medium). */
export default async function GradeSubjectsPage({ params }: PageProps<"/[lang]/grade/[grade]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);

  const [catalog, stats, hub] = await Promise.all([getCatalog(), getResourceStats("grade", lang), hubYears(lang, { level: "grade", grade })]);
  const subjects = gradeSubjects(catalog, grade, lang);
  const counts = countsBySubject(stats, grade);
  const years = yearRangeBySubject(stats, grade);
  const gradeName = GRADE_LABEL(grade)[lang];

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs(`/grade/${grade}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
        { label: gradeName, href: `/${lang}/grade/${grade}` },
      ]}
    >
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">{tf(lang, "subjectsHeading", { name: gradeName })}</h1>
      <YearChips label={t(lang, "browseByYear")} years={hub.map((y) => y.year)} hrefOf={(y) => yearHubPath(lang, { level: "grade", grade }, y)} />
      <SubjectList>
        {withPapersFirst(subjects, (s) => counts.get(s.id) ?? 0).map((s) => (
          <SubjectRow
            key={s.id}
            href={`/${lang}/grade/${grade}/${s.slug}`}
            slug={s.slug}
            name={s.names[lang]}
            lang={lang}
            papers={counts.get(s.id) ?? 0}
            first={years.get(s.id)?.first}
            last={years.get(s.id)?.last}
          />
        ))}
      </SubjectList>
    </PageShell>
  );
}
