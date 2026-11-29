import { Noto_Sans, Noto_Sans_Sinhala, Noto_Sans_Tamil } from "next/font/google";

/**
 * Self-hosted via next/font (no Google request at runtime). Latin is preloaded everywhere;
 * Sinhala/Tamil are not preloaded — the [lang] layout (Phase 3) adds the variable for the
 * script it needs, and unicode-range means browsers only fetch glyph files actually used.
 */
export const notoSans = Noto_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-sans",
});

export const notoSansSinhala = Noto_Sans_Sinhala({
  subsets: ["sinhala"],
  display: "swap",
  preload: false,
  variable: "--font-noto-sinhala",
});

export const notoSansTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  display: "swap",
  preload: false,
  variable: "--font-noto-tamil",
});

/** Font CSS-variable classes for each UI language (Latin is always included). */
export const fontClassForLang = {
  en: notoSans.variable,
  si: `${notoSans.variable} ${notoSansSinhala.variable}`,
  ta: `${notoSans.variable} ${notoSansTamil.variable}`,
} as const;
