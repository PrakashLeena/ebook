import type { Metadata } from "next";

import { LEVEL_IMAGE_FILES } from "@/config/levelImages.generated";
import { siteConfig } from "@/config/site";
import { LANGS, type Lang, type Level } from "@/shared/i18n/locales";

import { HREFLANG, MAX_TITLE, OG_LOCALE } from "./resource";

/** Largest pre-generated level image — the og:image of catalog pages (no separate OG assets). */
export function levelOgImage(level: Level) {
  const [f] = LEVEL_IMAGE_FILES[level];
  return { url: `/images/levels/${level}-${f.width}.webp`, width: f.width, height: f.height };
}

/** Same path in every language (only for pages that exist in all three). */
export const allLangPaths = (tail: string): Record<Lang, string> =>
  Object.fromEntries(LANGS.map((l) => [l, `/${l}${tail}`])) as Record<Lang, string>;

/**
 * Catalog-page metadata (docs/08-seo.md §2): localized title/description, canonical, hreflang
 * (only languages where the page exists + x-default "/"), Open Graph / Twitter, robots.
 */
export function pageMetadata(o: {
  lang: Lang;
  title: string;
  description: string;
  path: string;
  /** Equivalent page per language — include only languages where it exists. */
  langPaths: Partial<Record<Lang, string>>;
  keywords?: string[];
  level?: Level;
  noindex?: boolean;
}): Metadata {
  const languages: Record<string, string> = {};
  for (const l of LANGS) if (o.langPaths[l]) languages[HREFLANG[l]] = o.langPaths[l]!;
  languages["x-default"] = "/";
  const image = levelOgImage(o.level ?? "al");
  const fitsTemplate = o.title.length + siteConfig.name.length + 3 <= MAX_TITLE;
  return {
    title: fitsTemplate ? o.title : { absolute: o.title },
    description: o.description,
    keywords: o.keywords?.length ? o.keywords : [o.title, siteConfig.name, "Sri Lanka"],
    alternates: { canonical: o.path, languages },
    openGraph: {
      type: "website",
      title: o.title,
      description: o.description,
      url: o.path,
      siteName: siteConfig.name,
      locale: OG_LOCALE[o.lang],
      images: [image],
    },
    twitter: { card: "summary_large_image", title: o.title, description: o.description, images: [image.url] },
    robots: o.noindex ? { index: false, follow: true } : { index: true, follow: true },
  };
}
