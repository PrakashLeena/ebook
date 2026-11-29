import { ChoiceCard } from "@/components/nav/ChoiceCard";
import { ChoiceGrid } from "@/components/nav/ChoiceGrid";
import { Header } from "@/components/nav/Header";
import { MiniFooter } from "@/components/ui/Footer";
import { LANGS } from "@/lib/i18n/locales";
import { LANG_NATIVE_NAME, MEDIUM_CARD_SUBTITLE, MEDIUM_PROMPT } from "@/lib/i18n/ui";

export const revalidate = 3600;

const LETTER = { ta: "அ", en: "A", si: "අ" } as const;

/** "/" — medium selector. Zero-scroll, all three scripts, no client JS. */
export default function Home() {
  return (
    <div className="zs-shell">
      <Header />
      <p className="shrink-0 pt-3 text-center text-sm text-ink-2">{MEDIUM_PROMPT}</p>
      <ChoiceGrid rows={3}>
        {LANGS.map((lang) => (
          <ChoiceCard
            key={lang}
            href={`/${lang}`}
            lang={lang}
            variant="big"
            icon={<span className="font-bold">{LETTER[lang]}</span>}
            title={LANG_NATIVE_NAME[lang]}
            subtitle={<span lang="en">{MEDIUM_CARD_SUBTITLE[lang]}</span>}
          />
        ))}
      </ChoiceGrid>
      <MiniFooter lang="en" />
    </div>
  );
}
