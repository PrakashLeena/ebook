import type { Metadata } from "next";

import { type MediumAccent, MediumCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { Header } from "@/components/nav/Header";
import { HomePastPaperShortcuts } from "@/components/nav/PastPaperShortcuts";
import { HomeSearch } from "@/components/search/SearchStrip";
import { MiniFooter } from "@/components/ui/Footer";
import { type Lang, LANGS } from "@/shared/i18n/locales";
import { LANG_NATIVE_NAME, MEDIUM_CARD_SUBTITLE, MEDIUM_PROMPT, t } from "@/shared/i18n/ui";
import { levelKeywords } from "@/lib/seo/catalogText";
import { allLangPaths, pageMetadata } from "@/lib/seo/pageMeta";
import { SITE_NAME } from "@/shared/brand";

export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata({
    lang: "en",
    title: `${SITE_NAME} — Sri Lanka Past Papers (Tamil, English, Sinhala)`,
    description: t("en", "seoDescHome"),
    path: "/",
    langPaths: allLangPaths(""),
    keywords: levelKeywords("en"),
  }),
  title: { absolute: `${SITE_NAME} — Sri Lanka Past Papers (Tamil, English, Sinhala)` },
};

const ACCENT: Record<Lang, MediumAccent> = { ta: "maroon", en: "navy", si: "gold" };

/** "/" — medium selector + search + quick shortcuts. Zero-scroll, all three scripts, static (cookie read only in the browser). */
export default function Home() {
  return (
    <div className="zs-shell landing-surface">
      <Header />
      <main id="main" className="zs-main">
        <h1 className="mb-3 shrink-0 text-center text-sm font-semibold text-ink">{MEDIUM_PROMPT}</h1>
        <ChoiceGrid layout="cards">
          {LANGS.map((lang, i) => (
            <MediumCard
              key={lang}
              index={i}
              href={`/${lang}`}
              lang={lang}
              accent={ACCENT[lang]}
              title={LANG_NATIVE_NAME[lang]}
              subtitle={<span lang="en">{MEDIUM_CARD_SUBTITLE[lang]}</span>}
            />
          ))}
        </ChoiceGrid>
        <div className="mt-2 flex w-full shrink-0 flex-col gap-2">
          <HomeSearch />
          <HomePastPaperShortcuts />
        </div>
      </main>
      <MiniFooter lang="en" />
    </div>
  );
}
