import { type ReactNode, ViewTransition } from "react";

import type { Lang } from "@/shared/i18n/locales";
import { Footer } from "@/components/ui/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { breadcrumbList } from "@/lib/seo/jsonld";

import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { SearchStrip } from "@/components/search/SearchStrip";

import { Header } from "./Header";

type PageShellProps = {
  lang: Lang;
  crumbs: Crumb[];
  langPaths: Record<Lang, string>;
  /** Resource pages: crumbs end at the parent list, which is also where Back goes. */
  crumbsEndAtParent?: boolean;
  /** Full-width catalog and paper grids (not the paper-detail reading column). */
  wide?: boolean;
  /** Store, book and checkout pages: PayHere payment-methods banner in the footer. */
  paymentBanner?: boolean;
  children: ReactNode;
};

/** Scrollable content page: header, breadcrumbs, content (max 768px), full footer. */
export function PageShell({ lang, crumbs, langPaths, crumbsEndAtParent = false, wide = false, paymentBanner = false, children }: PageShellProps) {
  const parent = crumbsEndAtParent ? crumbs.at(-1) : crumbs.at(-2);
  const backHref = parent?.href ?? `/${lang}`;
  return (
    <div className="flex min-h-dvh flex-col">
      <Header lang={lang} backHref={backHref} langPaths={langPaths} />
      <SearchStrip lang={lang} />
      <Breadcrumbs lang={lang} items={crumbs} lastIsPage={!crumbsEndAtParent} wide={wide} />
      <JsonLd data={breadcrumbList(siteConfig.url, crumbs)} />
      <main id="main" className={`mx-auto w-full min-w-0 flex-1 px-4 pt-3 pb-6 ${wide ? "max-w-[1536px] lg:px-8" : "max-w-3xl"}`}>
        {/* Route cross-fade via the View Transitions API (no-op where unsupported). */}
        <ViewTransition>{children}</ViewTransition>
      </main>
      <Footer lang={lang} paymentBanner={paymentBanner} />
    </div>
  );
}

/** Same path in every language (the default for the language switch). */
export const samePathAllLangs = (path: string): Record<Lang, string> => ({
  ta: `/ta${path}`,
  en: `/en${path}`,
  si: `/si${path}`,
});
