import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { SectionTabs } from "@/components/resources/SectionTabs";
import { AlsoSearchedAs, GradeList } from "@/components/resources/SubjectPapers";
import { YearHub } from "@/components/resources/YearHub";
import { elaborationLinks, splitSections } from "@/lib/elaborations/section";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { gradeSubjectSeo } from "@/lib/seo/catalogText";
import { collectionPage } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/pageMeta";
import { hubYearParam, loadYearHub, yearHubMetadata } from "@/lib/seo/yearHub";
import {
  catalogForStaticParams,
  categoryMap,
  findCatalogSubject,
  getCatalog,
  getSubjectResources,
  gradeSubjects,
  inMedium,
  sourceMap,
} from "@/lib/db/queries";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { GRADES, LANGS, type Lang } from "@/shared/i18n/locales";
import { toRowView } from "@/lib/i18n/rowLabel";
import { t, tf } from "@/shared/i18n/ui";

import { gradeParam, langParam, slugParam } from "../../../params";

type Props = PageProps<"/[lang]/grade/[grade]/[subject]">;

export const revalidate = 3600;

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  const lang = langParam(params.lang);
  const catalog = await catalogForStaticParams();
  if (!catalog) return []; // no DB at build → render on demand (ISR)
  return GRADES.flatMap((grade) =>
    gradeSubjects(catalog, grade, lang).map((s) => ({ grade: String(grade), subject: s.slug })),
  );
}

/**
 * docs/18 S6: /[lang]/grade/[g]/[year] shares this dynamic segment (Next allows one name per
 * level). A 4-digit value is a year hub — subject slugs are never all digits.
 */
async function yearHub(props: Props) {
  const p = await props.params;
  const year = hubYearParam(p.subject);
  if (year == null) return null;
  const d = await loadYearHub(langParam(p.lang), { level: "grade", grade: gradeParam(p.grade) }, year);
  if (!d) notFound();
  return d;
}

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const grade = gradeParam(p.grade);
  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "grade", slugParam(p.subject));
  if (!subject || !subject.grades.includes(grade) || !inMedium(subject, lang)) notFound();
  const all = (await getSubjectResources(subject.id, lang)).filter((r) => r.grade === grade);
  const { papers: resources, elaborations } = splitSections(catalog, all);
  const sources = sourceMap(catalog);
  const used = [...new Set(resources.map((r) => r.sourceId).filter(Boolean))].map((id) => sources.get(id!)).filter((s) => s && s.type !== "doe");
  const seo = gradeSubjectSeo({
    lang,
    grade,
    subject,
    count: resources.length,
    sources: used.map((s) => s!.names[lang]),
    sourceNamesEn: used.map((s) => s!.names.en),
  });
  const path = `/${lang}/grade/${grade}/${subject.slug}`;
  return { lang, grade, catalog, subject, resources, elaborations, seo, path };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const hub = await yearHub(props);
  if (hub) return yearHubMetadata(hub);
  const { lang, grade, subject, resources, seo, path } = await load(props);
  return pageMetadata({
    lang,
    title: seo.title,
    description: seo.description,
    path, // ?term= / ?source= filters canonicalise to the base URL
    langPaths: Object.fromEntries(LANGS.filter((l) => inMedium(subject, l)).map((l) => [l, `/${l}/grade/${grade}/${subject.slug}`])),
    keywords: seo.keywords,
    level: "grade",
    noindex: resources.length === 0,
  });
}

/** "/[lang]/grade/[grade]/[subject]" — term tabs + source/category chips (client filter, URL state). */
export default async function GradeSubjectPage(props: Props) {
  const hub = await yearHub(props);
  if (hub) return <YearHub d={hub} />;
  const { lang, grade, catalog, subject, resources, elaborations, seo, path } = await load(props);
  const elabFor = elaborationLinks(elaborations, lang);
  const ctx = { lang, sources: sourceMap(catalog), categories: categoryMap(catalog), subjectName: subject.names[lang] };
  const rows = resources.map((r) => {
    const row = toRowView(r, ctx, "grade");
    const href = elabFor.get(r.id);
    return href ? { ...row, elaborationHref: href } : row;
  });

  const gradeName = GRADE_LABEL(grade)[lang];
  const second = lang === "ta" ? "en" : "ta";
  const basePath = `/${lang}/grade/${grade}/${subject.slug}`;
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}/grade/${grade}/${subject.slug}` : `/${l}/grade/${grade}`]),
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
      ]}
    >
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">
        {gradeName} · {subject.names[lang]}
      </h1>
      <SectionTabs lang={lang} active="papers" papersHref={basePath} elaborationsHref={`${basePath}/elaborations`} />
      <GradeList rows={rows} catalog={catalog} lang={lang} showTerms />
      {resources.length > 0 && <p className="mt-6 text-sm leading-relaxed text-ink-2">
        {seo.description}
        {lang !== "si" && <span className="block" lang={second}>
          {tf(second, "seoDescGradeSubject", { grade, count: resources.length, subject: subject.names[second], medium: MEDIUM_LABEL[lang][second], sources: "" })}
        </span>}
      </p>}
      <AlsoSearchedAs lang={lang} terms={seo.alsoSearchedAs} />
      <JsonLd
        data={collectionPage(
          siteConfig.url,
          { name: seo.title, path, lang, level: "grade" },
          rows.map((r) => ({ name: r.label, path: r.href, isFree: !r.isPaid })),
        )}
      />
    </PageShell>
  );
}
