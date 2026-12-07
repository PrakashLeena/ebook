import type { Metadata } from "next";
import { z } from "zod";

import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { SearchResultsPage } from "@/components/search/SearchResultsPage";
import { searchLabels } from "@/components/search/SearchStrip";
import { t, tf } from "@/shared/i18n/ui";

import { langParam } from "../params";

export async function generateMetadata({ params }: PageProps<"/[lang]/search">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "search"), robots: { index: false, follow: true } };
}

const qSchema = z.string().trim().max(120).catch("");

/** "/[lang]/search?q=" — all results of the global search (docs/16 N1). noindex; matching runs in the browser. */
export default async function SearchPage({ params, searchParams }: PageProps<"/[lang]/search">) {
  const lang = langParam((await params).lang);
  const raw = (await searchParams).q;
  const q = qSchema.parse(Array.isArray(raw) ? raw[0] : raw);
  return (
    <PageShell lang={lang} langPaths={samePathAllLangs("/search")} crumbs={[{ label: t(lang, "home"), href: `/${lang}` }, { label: t(lang, "search"), href: `/${lang}/search` }]}>
      <h1 className="mb-3 text-xl font-extrabold wrap-anywhere">{q ? tf(lang, "searchResultsFor", { q }) : t(lang, "search")}</h1>
      <SearchResultsPage lang={lang} q={q} labels={searchLabels(lang)} />
    </PageShell>
  );
}
