import { MediumCard, type Tint } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { Hero } from "@/components/nav/Hero";
import { MiniFooter } from "@/components/ui/Footer";
import { type Lang, LANGS } from "@/lib/i18n/locales";
import { LANG_NATIVE_NAME, MEDIUM_CARD_SUBTITLE, MEDIUM_PROMPT, t } from "@/lib/i18n/ui";

export const revalidate = 3600;

const GLYPH: Record<Lang, string> = { ta: "அ", en: "A", si: "අ" };
const TINT: Record<Lang, Tint> = { ta: "ol", en: "al", si: "grade" };

/** "/" — medium selector. Zero-scroll, all three scripts, no client JS. */
export default function Home() {
  return (
    <div className="zs-shell">
      <Hero tagline={t("en", "heroTagline")} lang="en" />
      <main id="main" className="zs-main">
        <h1 className="mb-3 shrink-0 text-center text-sm font-semibold text-ink-2">{MEDIUM_PROMPT}</h1>
        <ChoiceGrid layout="cards">
          {LANGS.map((lang, i) => (
            <MediumCard
              key={lang}
              index={i}
              href={`/${lang}`}
              lang={lang}
              glyph={GLYPH[lang]}
              tint={TINT[lang]}
              title={LANG_NATIVE_NAME[lang]}
              subtitle={<span lang="en">{MEDIUM_CARD_SUBTITLE[lang]}</span>}
            />
          ))}
        </ChoiceGrid>
      </main>
      <MiniFooter lang="en" />
    </div>
  );
}
