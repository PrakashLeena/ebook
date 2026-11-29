import { Noto_Sans } from "next/font/google";

/**
 * Latin: next/font (self-hosted at build time, preloaded everywhere).
 *
 * Tamil / Sinhala: self-hosted from /public/fonts at fixed, versioned URLs (@font-face in
 * globals.css, unicode-range limited to the script). next/font can only preload per layout, and
 * the [lang] layout serves all three languages — so it could either preload both scripts on every
 * page (+180 KB) or neither. Without a preload the script font is only discovered after the first
 * layout and holds back first paint / LCP (docs/09 §A4). With fixed URLs, next.config.mjs
 * preloads exactly the one font each /ta or /si page needs (HTTP Link header).
 *
 * The files are the variable (wght 100–900) script subsets of Noto Sans Tamil / Noto Sans Sinhala
 * from Google Fonts (SIL Open Font License 1.1). Bump the `-vN` suffix when replacing a file —
 * /fonts/* is served with an immutable cache header (next.config.mjs).
 */
export const notoSans = Noto_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-sans",
});

// Font URLs: /fonts/noto-sans-{tamil,sinhala}-v1.woff2 — used by @font-face in globals.css and
// by the preload Link headers (SCRIPT_FONT_URL) in next.config.mjs; keep all three in sync.

/** Classes (globals.css) that switch a script font on for the subtree. */
export const scriptFontClass = { ta: "font-script-ta", si: "font-script-si" } as const;

/** Font classes for each UI language (Latin is always included). */
export const fontClassForLang = {
  en: notoSans.variable,
  si: `${notoSans.variable} ${scriptFontClass.si}`,
  ta: `${notoSans.variable} ${scriptFontClass.ta}`,
} as const;

/** "/" and the global 404 show all three scripts. */
export const allFontsClass = `${notoSans.variable} ${scriptFontClass.ta} ${scriptFontClass.si}`;
