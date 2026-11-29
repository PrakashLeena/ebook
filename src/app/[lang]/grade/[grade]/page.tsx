import type { Metadata } from "next";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SubjectList, SubjectRow } from "@/components/resources/SubjectRow";
import { countsBySubject, getCatalog, getResourceStats, gradeSubjects } from "@/lib/db/queries";
import { GRADE_LABEL, LEVEL_SHORT } from "@/lib/i18n/dictionary";
import { GRADES } from "@/lib/i18n/locales";
import { t, tf } from "@/lib/i18n/ui";

import { gradeParam, langParam } from "../../params";

export const revalidate = 3600;
export const dynamicParams = false; // grades 6–10 only
export const generateStaticParams = () => GRADES.map((grade) => ({ grade: String(grade) }));

export async function generateMetadata({ params }: PageProps<"/[lang]/grade/[grade]">): Promise<Metadata> {
  const p = await params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);
  return { title: `${GRADE_LABEL(grade)[lang]} · ${t(lang, "chooseSubject")}` };
}

/** "/[lang]/grade/[grade]" — subjects taught in this grade (in this medium). */
export default async function GradeSubjectsPage({ params }: PageProps<"/[lang]/grade/[grade]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);

  const [catalog, stats] = await Promise.all([getCatalog(), getResourceStats("grade", lang)]);
  const subjects = gradeSubjects(catalog, grade, lang);
  const counts = countsBySubject(stats, grade);
  const gradeName = GRADE_LABEL(grade)[lang];

  return (
    <PageShell
      lang={lang}
      langPaths={samePathAllLangs(`/grade/${grade}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
        { label: gradeName, href: `/${lang}/grade/${grade}` },
      ]}
    >
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">{tf(lang, "subjectsHeading", { name: gradeName })}</h1>
      <SubjectList>
        {subjects.map((s) => (
          <SubjectRow
            key={s.id}
            href={`/${lang}/grade/${grade}/${s.slug}`}
            slug={s.slug}
            name={s.names[lang]}
            count={tf(lang, "papersCount", { n: counts.get(s.id) ?? 0 })}
          />
        ))}
      </SubjectList>
    </PageShell>
  );
}
