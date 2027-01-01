import { PageShell } from "@/components/nav/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { categoryMap, compareResources, sourceMap } from "@/lib/db/queries";
import { rowStrings } from "@/lib/i18n/strings";
import { toRowView } from "@/lib/i18n/rowLabel";
import { collectionPage } from "@/lib/seo/jsonld";
import { scopeName, type YearHubData, yearHubPath, yearHubTitle } from "@/lib/seo/yearHub";
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";
import { canonicalStream, resourceUrl, subjectUrl } from "@/shared/urls";

import { countPapers } from "@/shared/papers";
import { FlatResourceList } from "./ResourceList";
import { YearChips } from "./YearChips";

/** docs/18 S6: one year's free papers for a level (or grade), grouped by subject. */
export function YearHub({ d }: { d: YearHubData }) {
  const { lang, scope: s, year, catalog } = d;
  const ctxBase = { lang, sources: sourceMap(catalog), categories: categoryMap(catalog) };
  const strings = rowStrings(lang);
  const title = yearHubTitle(lang, s, year, MEDIUM_LABEL[lang][lang]);
  const parent = yearHubPath(lang, s);
  const second = lang === "ta" ? "en" : "ta";
  const crumbs =
    s.level === "grade"
      ? [
          { label: t(lang, "home"), href: `/${lang}` },
          { label: LEVEL_SHORT.grade[lang], href: `/${lang}/grade` },
          { label: scopeName(lang, s), href: parent },
          { label: String(year), href: d.path },
        ]
      : [
          { label: t(lang, "home"), href: `/${lang}` },
          { label: LEVEL_SHORT[s.level][lang], href: `/${lang}/${s.level}` },
          { label: t(lang, "pastPapers"), href: parent },
          { label: String(year), href: d.path },
        ];

  // Language switch: the same year in that medium, else that medium's list of years.
  const switchPaths = Object.fromEntries(LANGS.map((l) => [l, d.langPaths[l] ?? yearHubPath(l, s)])) as Record<Lang, string>;

  const sections = d.subjects.map((subject) => {
    const items = d.items.filter((i) => i.subjectId === subject.id).sort(compareResources);
    const href =
      s.level === "grade"
        ? subjectUrl(lang, subject, { grade: s.grade })
        : subjectUrl(lang, subject, s.level === "al" ? { stream: canonicalStream(subject) } : {});
    return { subject, items, href };
  });

  const jsonLd = collectionPage(
    siteConfig.url,
    { name: title, path: d.path, lang, level: s.level },
    d.items.map((i) => ({
      name: i.customTitle?.[lang] || i.title[lang], // generated titles already start with the year
      path: resourceUrl({ slug: i.slug, medium: lang, isPaid: false }),
      isFree: true,
      part: i.part,
      datePublished: i.publishedAt,
      dateModified: i.updatedAt,
    })),
  );

  return (
    <PageShell lang={lang} wide langPaths={switchPaths} crumbs={crumbs}>
      <JsonLd data={jsonLd} />
      <h1 className="text-2xl leading-snug font-extrabold sm:text-3xl">{title}</h1>
      <p className="mt-1.5 max-w-3xl text-sm text-ink-2">
        {tf(lang, "yearHubIntro", { year, level: scopeName(lang, s), medium: MEDIUM_LABEL[lang][lang] })}
        {lang !== "si" && <span className="block" lang={second}>
          {tf(second, "yearHubIntro", { year, level: scopeName(second, s), medium: MEDIUM_LABEL[lang][second] })}
        </span>}
      </p>
      <YearChips label={t(lang, "browseByYear")} years={d.years.map((y) => y.year)} current={year} hrefOf={(y) => yearHubPath(lang, s, y)} />
      {sections.map(({ subject, items, href }) => (
        <section key={subject.id} className="year-hub__subject mt-5" aria-labelledby={`yh-${subject.slug}`}>
          <h2 id={`yh-${subject.slug}`} className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-lg font-extrabold">
            <a href={href} className="hover:underline">
              {subject.names[lang]}
            </a>
            <span className="text-xs font-semibold text-ink-2">{tf(lang, "papersCount", { n: countPapers(items) })}</span>
          </h2>
          <FlatResourceList rows={items.map((r) => toRowView(r, { ...ctxBase, subjectName: subject.names[lang] }, "paper"))} lang={lang} strings={strings} />
        </section>
      ))}
    </PageShell>
  );
}
