import { type ReactNode, ViewTransition } from "react";

import type { Lang } from "@/shared/i18n/locales";
import { MiniFooter } from "@/components/ui/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { siteConfig } from "@/config/site";
import { breadcrumbList } from "@/lib/seo/jsonld";

import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { Header } from "./Header";

type ZeroScrollShellProps = {
  lang: Lang;
  backHref: string;
  langPaths: Record<Lang, string>;
  crumbs?: Crumb[];
  /** Slim hero strip above the cards (only "/" and "/[lang]"); the header then omits the wordmark. */
  hero?: ReactNode;
  /** Slim row under the cards, centred with them (e.g. the store link on /[lang]). */
  below?: ReactNode;
  /** Landing surfaces use the stronger background photo treatment. */
  landing?: boolean;
  children: ReactNode;
};

/** Header + optional crumbs/hero + centred card group + footer, exactly 100dvh. Pure Server Component. */
export function ZeroScrollShell({ lang, backHref, langPaths, crumbs, hero, below, landing = false, children }: ZeroScrollShellProps) {
  return (
    <div className={`zs-shell${landing ? " landing-surface" : ""}`}>
      <Header lang={lang} backHref={backHref} langPaths={langPaths} brand={!hero} />
      {crumbs ? <Breadcrumbs lang={lang} items={crumbs} /> : null}
      {crumbs ? <JsonLd data={breadcrumbList(siteConfig.url, crumbs)} /> : null}
      {hero}
      <main id="main" className="zs-main">
        {/* Route cross-fade via the View Transitions API (no-op where unsupported). */}
        <ViewTransition>
          {children}
          {below}
        </ViewTransition>
      </main>
      <MiniFooter lang={lang} />
    </div>
  );
}
