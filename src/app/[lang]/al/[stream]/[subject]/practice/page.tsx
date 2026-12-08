import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { PracticeSection } from "@/components/practice/PracticeSection";
import { findCatalogSubject, getCatalog, inMedium } from "@/lib/db/queries";
import { getSubjectPracticeSets } from "@/lib/db/queries/practice";
import { pageMetadata } from "@/lib/seo/pageMeta";
import { LEVEL_SHORT, STREAM } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";

import { langParam, slugParam, streamParam } from "../../../../params";

type Props = PageProps<"/[lang]/al/[stream]/[subject]/practice">;

export const revalidate = 3600;
export const generateStaticParams = () => [];

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const stream = streamParam(p.stream);
  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "al", slugParam(p.subject));
  if (!subject || !subject.streams.includes(stream) || !inMedium(subject, lang)) notFound();
  const sets = await getSubjectPracticeSets(subject.id, lang);
  return { lang, stream, subject, sets, basePath: `/${lang}/al/${stream}/${subject.slug}` };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, subject, sets, basePath } = await load(props);
  const title = `${subject.names[lang]} — ${t(lang, "sectionPractice")}`;
  return pageMetadata({
    lang,
    title,
    description: t(lang, "practiceDescription").replace("{title}", title).replace("{n}", String(sets[0]?.questionCount ?? 50)),
    path: `${basePath}/practice`,
    langPaths: { [lang]: `${basePath}/practice` } as Partial<Record<Lang, string>>,
    level: "al",
    noindex: sets.length === 0,
  });
}

/** "/[lang]/al/[stream]/[subject]/practice" — the subject's MCQ Practice sets (docs/18 S5). */
export default async function AlPracticeSectionPage(props: Props) {
  const { lang, stream, subject, sets, basePath } = await load(props);
  return (
    <PageShell
      lang={lang}
      wide
      langPaths={{ ta: `/ta/al/${stream}`, en: `/en/al/${stream}`, si: `/si/al/${stream}`, [lang]: `${basePath}/practice` }}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.al[lang], href: `/${lang}/al` },
        { label: STREAM[stream][lang], href: `/${lang}/al/${stream}` },
        { label: subject.names[lang], href: basePath },
        { label: t(lang, "sectionPractice"), href: `${basePath}/practice` },
      ]}
    >
      <PracticeSection
        lang={lang}
        level="al"
        subjectName={subject.names[lang]}
        papersHref={basePath}
        elaborationsHref={`${basePath}/elaborations`}
        sectionHref={`${basePath}/practice`}
        sets={sets}
      />
    </PageShell>
  );
}
