import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ElaborationsSection } from "@/components/elaborations/ElaborationsSection";
import { PageShell } from "@/components/nav/PageShell";
import { findCatalogSubject, getCatalog, getSubjectResources, inMedium } from "@/lib/db/queries";
import { type AppUser, requireStudentPage } from "@/lib/auth/session";
import { profileView } from "@/lib/library/profile";
import { elabAccess } from "@/lib/elaborations/access";
import { WithProfileAside } from "@/components/account/ProfileAside";
import { sectionPath, sectionQuery, splitSections } from "@/lib/elaborations/section";
import { GRADE_LABEL, LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { gradeParam, langParam, slugParam } from "../../../../params";

type Props = PageProps<"/[lang]/grade/[grade]/[subject]/elaborations">;

// Per student (sign-in gate, owned / saved state): never cached; the list is noindex (docs/14 R2).
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = langParam((await props.params).lang);
  return { title: t(lang, "sectionElaborations"), robots: { index: false, follow: true } };
}

/** "/[lang]/grade/[grade]/[subject]/elaborations" — the subject's Elaborations section (docs/14 R1). */
export default async function GradeElaborationsPage(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);
  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "grade", slugParam(p.subject));
  if (!subject || !subject.grades.includes(grade) || !inMedium(subject, lang)) notFound();

  const basePath = `/${lang}/grade/${grade}/${subject.slug}`;
  const sectionHref = `${basePath}/elaborations`;
  const gradeName = GRADE_LABEL(grade)[lang];
  const { type, year } = sectionQuery(await props.searchParams);
  // docs/14 R2: signed-out visitors never see the list — straight to Sign in / Sign up.
  const session = await requireStudentPage(lang, sectionPath(sectionHref, { type, year }));
  const all = (await getSubjectResources(subject.id, lang)).filter((r) => r.grade === grade);
  const { elaborations, papers } = splitSections(catalog, all);
  const access = await elabAccess((session.user as AppUser).id, elaborations);
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}/grade/${grade}/${subject.slug}/elaborations` : `/${l}/grade/${grade}`]),
  ) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
        { label: gradeName, href: `/${lang}/grade/${grade}` },
        { label: subject.names[lang], href: basePath },
        { label: t(lang, "sectionElaborations"), href: sectionHref },
      ]}
    >
      <WithProfileAside lang={lang} profile={await profileView(session.user as AppUser)}>
        <ElaborationsSection
          lang={lang}
          catalog={catalog}
          title={`${gradeName} · ${subject.names[lang]}`}
          subjectName={subject.names[lang]}
          papersHref={basePath}
          sectionHref={sectionHref}
          items={elaborations}
          papers={papers}
          access={access}
          type={type}
          year={year}
        />
      </WithProfileAside>
    </PageShell>
  );
}
