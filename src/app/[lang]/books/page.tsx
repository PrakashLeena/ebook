import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { medium, storeKeywords } from "@/lib/seo/catalogText";

import { Suspense } from "react";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { StoreGrid, StoreGridView, type StoreCard, type StoreStrings } from "@/components/store/StoreGrid";
import { getStore } from "@/lib/db/queries/store";
import { publicEnv } from "@/lib/env";
import { formatBytes, formatPrice } from "@/lib/format";
import { LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { LEVELS } from "@/shared/i18n/locales";
import { pageCount, t, tf } from "@/shared/i18n/ui";
import { publicObjectUrl } from "@/lib/r2/keys";

import { langParam } from "../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/books">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return pageMetadata({
    lang,
    title: tf(lang, "seoTitleBooks", { medium: medium(lang) }),
    description: tf(lang, "seoDescBooks", { medium: medium(lang) }),
    path: `/${lang}/books`,
    langPaths: allLangPaths("/books"),
    keywords: storeKeywords(lang),
  });
}

/** "/[lang]/books" — paid books & notes in this medium (docs/11 §4.1). */
export default async function StorePage({ params }: PageProps<"/[lang]/books">) {
  const lang = langParam((await params).lang);
  const items = await getStore(lang);
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  const mediumLabel = MEDIUM_LABEL[lang][lang];

  const cards: StoreCard[] = items.map((i) => ({
    id: i.id,
    slug: i.slug,
    level: i.level,
    subjectId: i.subjectId,
    subjectName: i.subjectName[lang],
    title: i.title[lang],
    price: formatPrice(i.priceCents, lang),
    priceCents: i.priceCents,
    meta: [i.subjectName[lang], mediumLabel, i.pages ? pageCount(lang, i.pages) : formatBytes(i.sizeBytes)].join(" · "),
    mediumLabel,
    cover: i.coverKey && base ? publicObjectUrl(base, i.coverKey) : undefined,
  }));
  const levels = LEVELS.filter((l) => items.some((i) => i.level === l)).map((l) => ({ key: l, label: LEVEL_SHORT[l][lang] }));
  const strings: StoreStrings = {
    all: t(lang, "all"),
    level: t(lang, "levelLabel"),
    subject: t(lang, "subjectLabel"),
    search: t(lang, "searchBooks"),
    sort: t(lang, "sortLabel"),
    sortNewest: t(lang, "sortNewest"),
    sortPriceLow: t(lang, "sortPriceLow"),
    clearFilters: t(lang, "clearFilters"),
    noMatch: t(lang, "noBooksMatch"),
    empty: t(lang, "noBooksYet"),
    browseFree: t(lang, "browseFreePapers"),
    buy: t(lang, "buy"),
    openInLibrary: t(lang, "openInLibrary"),
    ribbon: t(lang, "bookRibbon"),
  };
  const grid = { lang, items: cards, levels, freeHref: `/${lang}/al/past-papers`, strings };

  return (
    <PageShell
      paymentBanner
      wide
      lang={lang}
      langPaths={samePathAllLangs("/books")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "storeLink"), href: `/${lang}/books` },
      ]}
    >
      <h1 className="text-[22px] leading-snug font-extrabold sm:text-2xl">{t(lang, "storeLink")}</h1>
      <p className="mb-3 text-sm leading-relaxed text-ink-2">{t(lang, "storeIntro")}</p>
      <Suspense fallback={<StoreGridView {...grid} />}>
        <StoreGrid {...grid} />
      </Suspense>
      <p className="mt-6 text-center text-xs text-ink-2">{t(lang, "securedByPayhere")}</p>
    </PageShell>
  );
}
