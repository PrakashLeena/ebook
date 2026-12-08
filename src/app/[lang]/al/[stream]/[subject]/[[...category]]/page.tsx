import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { SubjectPapers, visibleTabs } from "@/components/resources/SubjectPapers";
import {
  catalogForStaticParams,
  categoriesFor,
  defaultCategoryFor,
  findCatalogSubject,
  getCatalog,
  getSubjectResources,
  inMedium,
  streamSubjects,
} from "@/lib/db/queries";
import { LEVEL_SHORT, STREAM } from "@/shared/i18n/dictionary";
import { LANGS, type Lang, STREAMS } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { subjectPageSeo } from "@/lib/seo/subjectPage";
import { getSubjectPracticeSets } from "@/lib/db/queries/practice";
import { elaborationLinks, splitSections } from "@/lib/elaborations/section";

import { categoryParam, langParam, slugParam, streamParam } from "../../../../params";

type Props = PageProps<"/[lang]/al/[stream]/[subject]/[[...category]]">;

export const revalidate = 3600;

/** Pre-render each subject's default tab; other tabs and new subjects render on demand (ISR). */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  const lang = langParam(params.lang);
  const catalog = await catalogForStaticParams();
  if (!catalog) return []; // no DB at build → render on demand (ISR)
  return STREAMS.flatMap((stream) =>
    streamSubjects(catalog, stream, lang).map((s) => ({ stream, subject: s.slug, category: [] as string[] })),
  );
}

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const stream = streamParam(p.stream);
  const subjectSlug = slugParam(p.subject);
  const categorySlug = categoryParam(p.category);

  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "al", subjectSlug);
  if (!subject || !subject.streams.includes(stream) || !inMedium(subject, lang)) notFound();

  // Old "elaboration-books" tab and any category-style elaborations URL → the Elaborations section.
  if (categorySlug === "elaboration-books" || categorySlug === "elaborations") {
    permanentRedirect(`/${lang}/al/${stream}/${subject.slug}/elaborations`);
  }
  const { papers: resources, elaborations } = splitSections(catalog, await getSubjectResources(subject.id, lang));
  const candidates = categoriesFor(catalog, subject, stream);
  const defaultCat = defaultCategoryFor(candidates, "al");
  const tabs = visibleTabs(candidates, defaultCat, resources);
  const active = categorySlug ? tabs.find((c) => c.slug === categorySlug) : (defaultCat ?? tabs[0]);
  if (!active) notFound();

  return { lang, stream, subject, catalog, resources, elaborations, tabs, active, defaultCat, categorySlug };
}

const seoOf = (d: Awaited<ReturnType<typeof load>>) =>
  subjectPageSeo({
    lang: d.lang,
    subject: d.subject,
    active: d.active,
    isDefault: d.active.id === d.defaultCat?.id,
    resources: d.resources,
    stream: d.stream,
  });

export async function generateMetadata(props: Props): Promise<Metadata> {
  return seoOf(await load(props)).metadata;
}

/** "/[lang]/al/[stream]/[subject]/[[category]]" — category tabs + year-grouped papers. */
export default async function AlSubjectPage(props: Props) {
  const data = await load(props);
  const { lang, stream, subject, catalog, resources, elaborations, tabs, active, defaultCat, categorySlug } = data;
  const basePath = `/${lang}/al/${stream}/${subject.slug}`;
  const practiceSets = await getSubjectPracticeSets(subject.id, lang);

  // The default tab lives at the base URL only (one URL per page).
  if (categorySlug && active.id === defaultCat?.id) permanentRedirect(basePath);

  const tail = `/al/${stream}/${subject.slug}${active.id === defaultCat?.id ? "" : `/${active.slug}`}`;
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}${tail}` : `/${l}/al/${stream}`]),
  ) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.al[lang], href: `/${lang}/al` },
        { label: STREAM[stream][lang], href: `/${lang}/al/${stream}` },
        { label: subject.names[lang], href: basePath },
      ]}
    >
      <SubjectPapers
        lang={lang}
        catalog={catalog}
        subject={subject}
        tabs={tabs}
        active={active}
        defaultCat={defaultCat}
        resources={resources}
        basePath={basePath}
        elaborationsHref={`${basePath}/elaborations`}
        elaborationFor={elaborationLinks(elaborations, lang)}
        practiceHref={practiceSets.length > 0 ? `${basePath}/practice` : undefined}
        seo={seoOf(data)}
      />
    </PageShell>
  );
}
