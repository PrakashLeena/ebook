import { type ReactNode, ViewTransition } from "react";

import type { Lang } from "@/lib/i18n/locales";
import { Footer } from "@/components/ui/Footer";

import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { Header } from "./Header";

type PageShellProps = {
  lang: Lang;
  crumbs: Crumb[];
  langPaths: Record<Lang, string>;
  children: ReactNode;
};

/** Scrollable content page: header, breadcrumbs, content (max 768px), full footer. */
export function PageShell({ lang, crumbs, langPaths, children }: PageShellProps) {
  const backHref = crumbs.length >= 2 ? crumbs[crumbs.length - 2].href : `/${lang}`;
  return (
    <div className="flex min-h-dvh flex-col">
      <Header lang={lang} backHref={backHref} langPaths={langPaths} />
      <Breadcrumbs lang={lang} items={crumbs} />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-3 pt-3 pb-6">
        {/* Route cross-fade via the View Transitions API (no-op where unsupported). */}
        <ViewTransition>{children}</ViewTransition>
      </main>
      <Footer lang={lang} />
    </div>
  );
}

/** Same path in every language (the default for the language switch). */
export const samePathAllLangs = (path: string): Record<Lang, string> => ({
  ta: `/ta${path}`,
  en: `/en${path}`,
  si: `/si${path}`,
});
