import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";


import { PackageBuilder } from "@/components/package/PackageBuilder";
import { packageProps } from "@/components/package/packageData";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SubjectList, SubjectRow } from "@/components/resources/SubjectRow";
import { countsBySubject, getCatalog, getResourceStats, olSubjects, presetsFor, yearRangeBySubject } from "@/lib/db/queries";
import { LEVEL, LEVEL_SHORT } from "@/shared/i18n/dictionary";
import { SUBJECT_GROUPS } from "@/shared/i18n/locales";
import { packageStrings } from "@/lib/i18n/strings";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { t, tf, type UiKey } from "@/shared/i18n/ui";

import { langParam } from "../params";

export const revalidate = 3600;

const GROUP_HEADING: Record<(typeof SUBJECT_GROUPS)[number], UiKey> = {
  core: "coreSubjects",
  basket: "basketSubjects",
};

export async function generateMetadata({ params }: PageProps<"/[lang]/ol">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleOl", { medium: medium(lang) }),
    description: tf(lang, "seoDescOl", { medium: medium(lang) }),
    path: `/${lang}/ol`,
    langPaths: allLangPaths("/ol"),
    keywords: levelKeywords(lang, "ol"),
    level: "ol",
  });
}

/** "/[lang]/ol" — subjects grouped Core / Basket (Subject.group) + Package Builder (O/L Core). */
export default async function OlPage({ params }: PageProps<"/[lang]/ol">) {
  const lang = langParam((await params).lang);
  const [catalog, stats] = await Promise.all([getCatalog(), getResourceStats("ol", lang)]);
  const subjects = olSubjects(catalog, lang);
  const counts = countsBySubject(stats);
  const years = yearRangeBySubject(stats);
  const pkg = packageProps(catalog, stats, subjects, presetsFor(catalog, "ol"), lang);

  // Ungrouped subjects (added in admin without a group) are listed with the basket subjects.
  const groups = SUBJECT_GROUPS.map((group) => ({
    group,
    subjects: subjects.filter((s) => (s.group ?? "basket") === group),
  })).filter((g) => g.subjects.length > 0);

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs("/ol")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.ol[lang], href: `/${lang}/ol` },
      ]}
    >
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">{LEVEL.ol[lang]}</h1>
      {groups.map(({ group, subjects: list }) => (
        <section key={group} aria-labelledby={`grp-${group}`} className="mb-4">
          <h2 id={`grp-${group}`} className="mb-2 text-[13px] font-extrabold tracking-wide text-ink-2 uppercase">
            {t(lang, GROUP_HEADING[group])}
          </h2>
          <SubjectList>
            {list.map((s) => (
              <SubjectRow
                key={s.id}
                href={`/${lang}/ol/${s.slug}`}
                slug={s.slug}
                name={s.names[lang]}
                count={
                  years.has(s.id)
                    ? tf(lang, "papersCountYears", {
                        n: counts.get(s.id) ?? 0,
                        years: `${years.get(s.id)!.first}–${years.get(s.id)!.last}`,
                      })
                    : tf(lang, "papersCount", { n: counts.get(s.id) ?? 0 })
                }
              />
            ))}
          </SubjectList>
        </section>
      ))}
      {pkg.subjects.length > 0 ? (
        <PackageBuilder {...pkg} level="ol" medium={lang} siteKey={turnstileSiteKey()} strings={packageStrings(lang)} />
      ) : null}
    </PageShell>
  );
}
