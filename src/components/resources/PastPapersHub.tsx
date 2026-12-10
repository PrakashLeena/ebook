import type { Metadata } from "next";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SubjectList, SubjectRow, withPapersFirst } from "@/components/resources/SubjectRow";
import {
  countsBySubject,
  getCatalog,
  getPastPaperHubSubjects,
  getResourceStats,
  type ResourceStatRow,
} from "@/lib/db/queries";
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";
import { levelKeywords } from "@/lib/seo/catalogText";
import { pageMetadata } from "@/lib/seo/pageMeta";
import { canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";
import { hubYears, yearHubPath } from "@/lib/seo/yearHub";

import { YearChips } from "./YearChips";

function countsForCategory(rows: ResourceStatRow[], categoryId: string) {
  const papers = rows.filter((row) => row.categoryId === categoryId && !row.isPaid);
  return { papers, counts: countsBySubject(papers) };
}

export async function pastPapersHubMetadata(lang: Lang, level: "al" | "ol"): Promise<Metadata> {
  const titleKey: "seoTitleAlHub" | "seoTitleOlHub" = level === "al" ? "seoTitleAlHub" : "seoTitleOlHub";
  const descriptionKey: "seoDescAlHub" | "seoDescOlHub" = level === "al" ? "seoDescAlHub" : "seoDescOlHub";
  const path = `/${lang}/${level}/past-papers`;
  return pageMetadata({
    lang,
    title: tf(lang, titleKey, { medium: MEDIUM_LABEL[lang].en }),
    description: tf(lang, descriptionKey, { medium: MEDIUM_LABEL[lang][lang] }),
    path,
    langPaths: { ta: `/ta/${level}/past-papers`, en: `/en/${level}/past-papers`, si: `/si/${level}/past-papers` },
    keywords: levelKeywords(lang, level, (await hubYears(lang, { level })).map((y) => y.year)),
    level,
  });
}

export async function PastPapersHub({ lang, level }: { lang: Lang; level: "al" | "ol" }) {
  const catalog = await getCatalog();
  const category = catalog.categories.find((item) => item.slug === "past-papers" && item.levels.includes(level));
  if (!category) throw new Error(`Missing past-papers category for ${level}`);

  const [stats, paperYears, hub] = await Promise.all([
    getResourceStats(level, lang),
    getPastPaperHubSubjects(level, lang, category.id),
    hubYears(lang, { level }, catalog),
  ]);
  const { papers, counts } = countsForCategory(stats, category.id);
  const years = new Map<string, number[]>();
  for (const row of papers) {
    if (row.year == null) continue;
    const list = years.get(row.subjectId) ?? [];
    list.push(row.year);
    years.set(row.subjectId, list);
  }
  const latestBySubject = new Map(paperYears.map((item) => [item.subjectId, item.years]));
  const subjects = catalog.subjects
    .filter((subject) => subject.level === level && subject.mediums.includes(lang))
    .sort((a, b) => a.order - b.order);
  const home = `/${lang}`;
  const path = `/${lang}/${level}/past-papers`;
  const titleKey: "seoTitleAlHub" | "seoTitleOlHub" = level === "al" ? "seoTitleAlHub" : "seoTitleOlHub";
  const levelName = LEVEL_SHORT[level][lang];
  const papersOf = (subjectId: string) => counts.get(subjectId) ?? 0;
  const group = (
    <SubjectList>
      {withPapersFirst(subjects, (subject) => papersOf(subject.id)).map((subject) => {
        const subjectYears = years.get(subject.id) ?? [];
        const recent = latestBySubject.get(subject.id) ?? [];
        const href = level === "al" ? subjectUrl(lang, subject, { stream: canonicalStream(subject) }) : subjectUrl(lang, subject);
        return (
          <SubjectRow
            key={subject.id}
            href={href}
            slug={subject.slug}
            name={subject.names[lang]}
            lang={lang}
            papers={papersOf(subject.id)}
            first={subjectYears.length ? Math.min(...subjectYears) : undefined}
            last={subjectYears.length ? Math.max(...subjectYears) : undefined}
            paperLinks={recent.map(({ year, slug }) => ({ year, href: resourceUrl({ slug, medium: lang, isPaid: false }) }))}
            paperLinksLabel={tf(lang, "papersByYear", { subject: subject.names[lang] })}
          />
        );
      })}
    </SubjectList>
  );

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs(`/${level}/past-papers`)}
      crumbs={[
        { label: t(lang, "home"), href: home },
        { label: levelName, href: `/${lang}/${level}` },
        { label: t(lang, "pastPapers"), href: path },
      ]}
    >
      <h1 className="mb-1 text-2xl leading-snug font-extrabold">{tf(lang, titleKey, { medium: MEDIUM_LABEL[lang][lang] })}</h1>
      {/* docs/18 S6: year hubs first (newest year leads), then the subjects. */}
      <YearChips label={t(lang, "browseByYear")} years={hub.map((y) => y.year)} hrefOf={(y) => yearHubPath(lang, { level }, y)} />
      {group}
    </PageShell>
  );
}
