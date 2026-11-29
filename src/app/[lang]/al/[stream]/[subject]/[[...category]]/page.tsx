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
import { LEVEL_SHORT, STREAM } from "@/lib/i18n/dictionary";
import { LANGS, type Lang, STREAMS } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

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

  const resources = await getSubjectResources(subject.id, lang);
  const candidates = categoriesFor(catalog, subject, stream);
  const defaultCat = defaultCategoryFor(candidates, "al");
  const tabs = visibleTabs(candidates, defaultCat, resources);
  const active = categorySlug ? tabs.find((c) => c.slug === categorySlug) : (defaultCat ?? tabs[0]);
  if (!active) notFound();

  return { lang, stream, subject, catalog, resources, tabs, active, defaultCat, categorySlug };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, subject, active, defaultCat } = await load(props);
  const tab = active.id === defaultCat?.id ? "" : ` · ${active.names[lang]}`;
  return { title: `${LEVEL_SHORT.al[lang]} ${subject.names[lang]}${tab}` };
}

/** "/[lang]/al/[stream]/[subject]/[[category]]" — category tabs + year-grouped papers. */
export default async function AlSubjectPage(props: Props) {
  const { lang, stream, subject, catalog, resources, tabs, active, defaultCat, categorySlug } = await load(props);
  const basePath = `/${lang}/al/${stream}/${subject.slug}`;

  // The default tab lives at the base URL only (one URL per page).
  if (categorySlug && active.id === defaultCat?.id) permanentRedirect(basePath);

  const tail = `/al/${stream}/${subject.slug}${active.id === defaultCat?.id ? "" : `/${active.slug}`}`;
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}${tail}` : `/${l}/al/${stream}`]),
  ) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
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
      />
    </PageShell>
  );
}
