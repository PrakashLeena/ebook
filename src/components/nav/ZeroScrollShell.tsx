import type { ReactNode } from "react";

import type { Lang } from "@/lib/i18n/locales";
import { MiniFooter } from "@/components/ui/Footer";

import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { Header } from "./Header";

type ZeroScrollShellProps = {
  lang: Lang;
  backHref: string;
  langPaths: Record<Lang, string>;
  crumbs?: Crumb[];
  /** Slim row between the grid and the footer (e.g. the store link on /[lang]). */
  below?: ReactNode;
  children: ReactNode;
};

/** Header + optional crumbs + <ChoiceGrid> + footer, exactly 100dvh. Pure Server Component. */
export function ZeroScrollShell({ lang, backHref, langPaths, crumbs, below, children }: ZeroScrollShellProps) {
  return (
    <div className="zs-shell">
      <Header lang={lang} backHref={backHref} langPaths={langPaths} />
      {crumbs ? <Breadcrumbs lang={lang} items={crumbs} /> : null}
      {children}
      {below}
      <MiniFooter lang={lang} />
    </div>
  );
}
