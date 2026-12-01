import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { streamSeo } from "@/lib/seo/catalogText";


import { PackageBuilder } from "@/components/package/PackageBuilder";
import { packageProps } from "@/components/package/packageData";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SubjectList, SubjectRow } from "@/components/resources/SubjectRow";
import { countsBySubject, getCatalog, getResourceStats, presetsFor, streamSubjects, yearRangeBySubject } from "@/lib/db/queries";
import { LEVEL_SHORT, STREAM } from "@/shared/i18n/dictionary";
import { STREAMS } from "@/shared/i18n/locales";
import { packageStrings } from "@/lib/i18n/strings";
import { turnstileSiteKey } from "@/lib/security/turnstile-keys";
import { t, tf } from "@/shared/i18n/ui";

import { langParam, streamParam } from "../../params";

export const revalidate = 3600;
export const dynamicParams = false; // the five streams are fixed
export const generateStaticParams = () => STREAMS.map((stream) => ({ stream }));

export async function generateMetadata({ params }: PageProps<"/[lang]/al/[stream]">): Promise<Metadata> {
  const p = await params;
  const lang = langParam(p.lang);
  const stream = streamParam(p.stream);
  const subjects = streamSubjects(await getCatalog(), stream, lang).map((s) => s.names[lang]);
  return pageMetadata({
    lang,
    ...streamSeo(lang, stream, subjects),
    path: `/${lang}/al/${stream}`,
    langPaths: allLangPaths(`/al/${stream}`),
    level: "al",
  });
}

/** "/[lang]/al/[stream]" — subjects in this stream (in this medium) + Package Builder. */
export default async function StreamPage({ params }: PageProps<"/[lang]/al/[stream]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const stream = streamParam(p.stream);

  const [catalog, stats] = await Promise.all([getCatalog(), getResourceStats("al", lang)]);
  const subjects = streamSubjects(catalog, stream, lang);
  const counts = countsBySubject(stats);
  const years = yearRangeBySubject(stats);
  const pkg = packageProps(catalog, stats, subjects, presetsFor(catalog, "al", stream), lang);

  return (
    <PageShell
      lang={lang}
      wide
      langPaths={samePathAllLangs(`/al/${stream}`)}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.al[lang], href: `/${lang}/al` },
        { label: STREAM[stream][lang], href: `/${lang}/al/${stream}` },
      ]}
    >
      <h1 className="mb-2.5 text-[22px] leading-snug font-extrabold">
        {tf(lang, "subjectsHeading", { name: STREAM[stream][lang] })}
      </h1>
      <SubjectList>
        {subjects.map((s) => (
          <SubjectRow
            key={s.id}
            href={`/${lang}/al/${stream}/${s.slug}`}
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
      {pkg.subjects.length > 0 ? (
        <PackageBuilder
          {...pkg}
          level="al"
          stream={stream}
          medium={lang}
          siteKey={turnstileSiteKey()}
          strings={packageStrings(lang)}
        />
      ) : null}
    </PageShell>
  );
}
