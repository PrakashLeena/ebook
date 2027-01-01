import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { PageShell } from "@/components/nav/PageShell";
import { PracticeApp } from "@/components/practice/PracticeApp";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { getCatalog, getResourceDetail } from "@/lib/db/queries";
import { getPracticeSet } from "@/lib/db/queries/practice";
import { practiceStrings } from "@/lib/i18n/strings";
import { quiz } from "@/lib/seo/jsonld";
import { elaborationsCategory } from "@/lib/elaborations/section";
import { pageMetadata } from "@/lib/seo/pageMeta";
import { LEVEL_SHORT } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { practiceUrl } from "@/shared/mcq";
import { resourceUrl, subjectUrl } from "@/shared/urls";

import { langParam } from "../../params";

type Props = PageProps<"/[lang]/practice/[slug]">;

// The page (questions, no answers) is the same for everyone → ISR; attempts are API calls.
export const revalidate = 3600;
export async function generateStaticParams() {
  return []; // rendered on first visit, then cached
}

const slugOf = (value: string) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 200) notFound();
  return value;
};

async function load(props: Props) {
  const p = await props.params;
  const lang = langParam(p.lang);
  const set = await getPracticeSet(slugOf(p.slug));
  if (!set) notFound();
  // A set exists in its own medium only (UI language = medium).
  if (set.medium !== lang) permanentRedirect(practiceUrl(set.medium, set.slug));
  return { lang, set };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, set } = await load(props);
  const path = practiceUrl(lang, set.slug);
  return pageMetadata({
    lang,
    title: set.title[lang],
    keywords: [set.title.en, set.title.ta, "Sri Lanka MCQ practice"],
    description: t(lang, "practiceDescription").replace("{title}", set.title[lang]).replace("{n}", String(set.questionCount)),
    path,
    langPaths: { [lang]: path } as Partial<Record<Lang, string>>,
    level: set.level,
  });
}

/** "/[lang]/practice/[slug]" — timed MCQ practice for one past paper (docs/18 S5). */
export default async function PracticePage(props: Props) {
  const { lang, set } = await load(props);
  const [catalog, paper] = await Promise.all([getCatalog(), getResourceDetail(set.paperId, set.subjectId)]);
  const subject = catalog.subjects.find((s) => s.id === set.subjectId);
  const subjectHref = subject ? subjectUrl(lang, subject) : `/${lang}/${set.level}`;
  const paperHref = paper ? resourceUrl({ ...paper, elaboration: paper.categoryId === elaborationsCategory(catalog)?.id }) : subjectHref;
  const path = practiceUrl(lang, set.slug);

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={{ ta: `/ta/${set.level}`, en: `/en/${set.level}`, si: `/si/${set.level}`, [lang]: path }}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT[set.level][lang], href: `/${lang}/${set.level}` },
        ...(subject ? [{ label: subject.names[lang], href: subjectHref }] : []),
        { label: t(lang, "sectionPractice"), href: subject ? `${subjectHref}/practice` : path },
        { label: set.year ? String(set.year) : set.title[lang], href: path },
      ]}
    >
      <JsonLd
        data={quiz(siteConfig.url, {
          name: set.title[lang],
          path,
          lang,
          level: set.level,
          subject: subject?.names.en,
          questionCount: set.questionCount,
          durationSec: set.durationSec,
          paperPath: paper ? paperHref : undefined,
          datePublished: set.publishedAt ?? undefined,
          dateModified: set.updatedAt ?? undefined,
        })}
      />
      <h1 className="mb-3 text-[22px] leading-snug font-extrabold sm:text-3xl">{set.title[lang]}</h1>
      <p className="mb-3 text-sm text-ink-2">
        {t(lang, "practiceDescription").replace("{title}", set.title[lang]).replace("{n}", String(set.questionCount))}
        {lang !== "si" && <span lang={lang === "ta" ? "en" : "ta"}> · {set.title[lang === "ta" ? "en" : "ta"]}</span>}
      </p>
      <PracticeApp
        slug={set.slug}
        title={set.title[lang]}
        questions={set.questions}
        durationSec={set.durationSec}
        paperHref={paperHref}
        loginHref={`/${lang}/login?next=${encodeURIComponent(path)}`}
        strings={practiceStrings(lang)}
      />
    </PageShell>
  );
}
