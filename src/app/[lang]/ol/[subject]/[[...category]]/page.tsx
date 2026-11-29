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
  olSubjects,
} from "@/lib/db/queries";
import { LEVEL_SHORT } from "@/lib/i18n/dictionary";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/ui";

import { categoryParam, langParam, slugParam } from "../../../params";

type Props = PageProps<"/[lang]/ol/[subject]/[[...category]]">;

export const revalidate = 3600;

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  const lang = langParam(params.lang);
  const catalog = await catalogForStaticParams();
  if (!catalog) return []; // no DB at build → render on demand (ISR)
  return olSubjects(catalog, lang).map((s) => ({ subject: s.slug, category: [] as string[] }));
}

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const subjectSlug = slugParam(p.subject);
  const categorySlug = categoryParam(p.category);

  const catalog = await getCatalog();
  const subject = findCatalogSubject(catalog, "ol", subjectSlug);
  if (!subject || !inMedium(subject, lang)) notFound();

  const resources = await getSubjectResources(subject.id, lang);
  const candidates = categoriesFor(catalog, subject);
  const defaultCat = defaultCategoryFor(candidates, "ol");
  const tabs = visibleTabs(candidates, defaultCat, resources);
  const active = categorySlug ? tabs.find((c) => c.slug === categorySlug) : (defaultCat ?? tabs[0]);
  if (!active) notFound();

  return { lang, subject, catalog, resources, tabs, active, defaultCat, categorySlug };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, subject, active, defaultCat } = await load(props);
  const tab = active.id === defaultCat?.id ? "" : ` · ${active.names[lang]}`;
  return { title: `${LEVEL_SHORT.ol[lang]} ${subject.names[lang]}${tab}` };
}

/** "/[lang]/ol/[subject]/[[category]]" — same as the A/L subject page; term papers use term tabs. */
export default async function OlSubjectPage(props: Props) {
  const { lang, subject, catalog, resources, tabs, active, defaultCat, categorySlug } = await load(props);
  const basePath = `/${lang}/ol/${subject.slug}`;
  if (categorySlug && active.id === defaultCat?.id) permanentRedirect(basePath);

  const tail = `/ol/${subject.slug}${active.id === defaultCat?.id ? "" : `/${active.slug}`}`;
  const langPaths = Object.fromEntries(
    LANGS.map((l) => [l, inMedium(subject, l) ? `/${l}${tail}` : `/${l}/ol`]),
  ) as Record<Lang, string>;

  return (
    <PageShell
      lang={lang}
      langPaths={langPaths}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.ol[lang], href: `/${lang}/ol` },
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
