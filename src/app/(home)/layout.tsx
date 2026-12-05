import { JsonLd } from "@/components/seo/JsonLd";
import { Background } from "@/components/ui/Background";
import { Preloader } from "@/components/ui/Preloader";
import { PreloaderScript } from "@/components/ui/PreloaderScript";
import { baseMetadata, baseViewport } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { organization, website } from "@/lib/seo/jsonld";
import { t } from "@/shared/i18n/ui";

import { allFontsClass } from "../fonts";
import "../globals.css";

export const metadata = baseMetadata;
export const viewport = baseViewport;

/** Root layout for "/" only — the medium selector shows all three scripts, so load all fonts. */
export default function HomeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-LK" className={`${allFontsClass} antialiased`} suppressHydrationWarning>
      <head>
        <PreloaderScript />
      </head>
      <body>
        <Background />
        <Preloader skipLabel={t("en", "skipIntro")} />
        {children}
        <JsonLd data={[organization(siteConfig.url, siteConfig.contactEmail), website(siteConfig.url)]} />
      </body>
    </html>
  );
}
