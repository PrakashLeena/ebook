import type { Metadata } from "next";
import { pageMetadata, allLangPaths } from "@/lib/seo/pageMeta";
import { medium, storeKeywords } from "@/lib/seo/catalogText";

import { Suspense } from "react";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { StoreGrid, StoreGridView, type StoreCard } from "@/components/store/StoreGrid";
import { getStore } from "@/lib/db/queries/store";
import { publicEnv } from "@/lib/env";
import { formatBytes, formatPrice } from "@/lib/format";
import { LEVEL_SHORT } from "@/shared/i18n/dictionary";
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

/** "/[lang]/books" — paid books & notes in this medium (docs/03-ui-design.md §4.5). */
export default async function StorePage({ params }: PageProps<"/[lang]/books">) {
  const lang = langParam((await params).lang);
  const items = await getStore(lang);
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;

  const cards: StoreCard[] = items.map((i) => ({
    id: i.id,
    slug: i.slug,
    level: i.level,
    subjectId: i.subjectId,
    subjectName: i.subjectName[lang],
    title: i.title[lang],
    price: formatPrice(i.priceCents, lang),
    meta: [i.subjectName[lang], i.pages ? pageCount(lang, i.pages) : formatBytes(i.sizeBytes)].join(" · "),
    cover: i.coverKey && base ? publicObjectUrl(base, i.coverKey) : undefined,
  }));
  const levels = LEVELS.filter((l) => items.some((i) => i.level === l)).map((l) => ({ key: l, label: LEVEL_SHORT[l][lang] }));
  const strings = { all: t(lang, "all"), subject: t(lang, "subjectLabel"), empty: t(lang, "noBooksYet") };

  return (
    <PageShell
      paymentBanner
      lang={lang}
      langPaths={samePathAllLangs("/books")}
      crumbs={[
        { label: t(lang, "home"), href: `/${lang}` },
        { label: t(lang, "storeLink"), href: `/${lang}/books` },
      ]}
    >
      <h1 className="mb-3 text-[22px] font-extrabold">{t(lang, "storeLink")}</h1>
      <Suspense fallback={<StoreGridView lang={lang} items={cards} levels={levels} strings={strings} />}>
        <StoreGrid lang={lang} items={cards} levels={levels} strings={strings} />
      </Suspense>
      <p className="mt-6 text-center text-xs text-ink-2">{t(lang, "securedByPayhere")}</p>
    </PageShell>
  );
}
