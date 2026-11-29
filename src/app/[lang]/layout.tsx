import { notFound } from "next/navigation";
import { lang as rootLang } from "next/root-params";

import { JsonLd } from "@/components/seo/JsonLd";
import { baseMetadata, baseViewport } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { organization, website } from "@/lib/seo/jsonld";
import { HTML_LANG, isLang, LANGS } from "@/lib/i18n/locales";

import { fontClassForLang } from "../fonts";
import "../globals.css";

export const metadata = baseMetadata;
export const viewport = baseViewport;

/**
 * Pre-render /ta, /en, /si. dynamicParams stays true (the default): a layout's `false` is
 * inherited by every child route, which would 404 new subjects and non-default tabs until the
 * next deploy. Unknown langs are rejected below with notFound().
 */
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

/** Root layout for every /[lang] page: <html lang="ta-LK|en-LK|si-LK"> + only that script's font. */
export default async function LangRootLayout({ children }: LayoutProps<"/[lang]">) {
  const lang = await rootLang();
  if (!isLang(lang)) notFound();

  return (
    <html lang={HTML_LANG[lang]} className={`${fontClassForLang[lang]} antialiased`}>
      <body>
        {children}
        <JsonLd data={[organization(siteConfig.url, siteConfig.contactEmail), website(siteConfig.url)]} />
      </body>
    </html>
  );
}
