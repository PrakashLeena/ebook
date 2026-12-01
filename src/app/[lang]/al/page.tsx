import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { levelKeywords, medium } from "@/lib/seo/catalogText";


import { StreamCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { samePathAllLangs } from "@/components/nav/PageShell";
import { ZeroScrollShell } from "@/components/nav/ZeroScrollShell";
import { STREAM_ICON } from "@/components/ui/icons";
import { getCatalog, streamSubjects } from "@/lib/db/queries";
import { LEVEL_SHORT, STREAM } from "@/shared/i18n/dictionary";
import { STREAMS } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/al">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleAl", { medium: medium(lang) }),
    description: tf(lang, "seoDescAl", { medium: medium(lang), streams: STREAMS.map((s) => STREAM[s][lang]).join(", ") }),
    path: `/${lang}/al`,
    langPaths: allLangPaths("/al"),
    keywords: levelKeywords(lang, "al"),
    level: "al",
  });
}

/** "/[lang]/al" — 5 stream cards with a one-line subject preview. Zero-scroll. */
export default async function StreamsPage({ params }: PageProps<"/[lang]/al">) {
  const lang = langParam((await params).lang);
  const catalog = await getCatalog();

  return (
    <ZeroScrollShell
      lang={lang}
      backHref={`/${lang}`}
      langPaths={samePathAllLangs("/al")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: LEVEL_SHORT.al[lang], href: `/${lang}/al` },
      ]}
    >
      <h1 className="sr-only">{t(lang, "chooseStream")}</h1>
      <ChoiceGrid layout="rows">
        {STREAMS.map((stream, i) => {
          const Icon = STREAM_ICON[stream];
          const preview = streamSubjects(catalog, stream, lang)
            .map((s) => (s.shortNames ?? s.names)[lang])
            .join(" · ");
          return (
            <StreamCard
              key={stream}
              index={i}
              href={`/${lang}/al/${stream}`}
              icon={<Icon size={22} />}
              title={STREAM[stream][lang]}
              subtitle={preview || undefined}
            />
          );
        })}
      </ChoiceGrid>
    </ZeroScrollShell>
  );
}
