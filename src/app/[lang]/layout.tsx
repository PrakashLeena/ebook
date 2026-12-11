import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lang as rootLang } from "next/root-params";

import { RememberLang } from "@/components/nav/RememberLang";
import { JsonLd } from "@/components/seo/JsonLd";
import { Background } from "@/components/ui/Background";
import { PreloaderScript } from "@/components/ui/PreloaderScript";
import { baseMetadata, baseViewport } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { organization, website } from "@/lib/seo/jsonld";
import { HTML_LANG, isLang, LANGS } from "@/shared/i18n/locales";
import { MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { t, tf } from "@/shared/i18n/ui";

import { fontClassForLang } from "../fonts";
import { langParam } from "./params";
import "../globals.css";

export const viewport = baseViewport;

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return {
    ...baseMetadata,
    description: tf(lang, "seoDescLang", { medium: MEDIUM_LABEL[lang][lang] }),
  };
}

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
    <html lang={HTML_LANG[lang]} className={`${fontClassForLang[lang]} antialiased`} suppressHydrationWarning>
      <head>
        <PreloaderScript skipLabel={t(lang, "skipIntro")} />
        {/* Past Papers grid ⇄ list (docs/14 R5.1), applied before paint. */}
        <script
          dangerouslySetInnerHTML={{
            __html: 'try{if(localStorage.getItem("slb_papers_view")==="list")document.documentElement.dataset.papersView="list"}catch(e){}',
          }}
        />
      </head>
      <body>
        <Background />
        <RememberLang lang={lang} />
        {children}
        <JsonLd data={[organization(siteConfig.url, siteConfig.contactEmail), website(siteConfig.url)]} />
      </body>
    </html>
  );
}
