"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import type { Lang, Term } from "@/shared/i18n/locales";
import type { RowView } from "@/lib/i18n/rowLabel";

import { EmptyState } from "./EmptyState";
import { type Chip, FilterChips } from "./FilterChips";
import { FlatResourceList } from "./ResourceList";
import type { RowStrings } from "./ResourceRow";
import { TermTabs } from "./TermTabs";

export type GradeBrowserStrings = RowStrings & {
  all: string;
  term: string;
  noPapersYet: string;
  terms: Record<Term, string>;
};

const isTerm = (v: string | null): v is `${Term}` => v === "1" || v === "2" || v === "3";

/**
 * Term tabs + filter chips over an already-loaded list (lists are small → instant).
 * State lives in the URL (?term=2&source=western-province) so it is shareable;
 * the page canonical stays the base URL.
 */
export function GradeBrowser({
  rows,
  chips,
  defaultTerm,
  showTerms,
  lang,
  strings,
}: {
  rows: RowView[];
  chips: Chip[];
  defaultTerm: Term;
  showTerms: boolean;
  lang: Lang;
  strings: GradeBrowserStrings;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const termParam = params.get("term");
  const term: Term = isTerm(termParam) ? (Number(termParam) as Term) : defaultTerm;
  // Chip keys are "source:<slug>" or "category:<slug>" ↔ URL ?source=<slug> / ?category=<slug>.
  const fromUrl = params.get("source")
    ? `source:${params.get("source")}`
    : params.get("category")
      ? `category:${params.get("category")}`
      : "";
  const filter = chips.some((c) => c.key === fromUrl) ? fromUrl : "";

  const update = useCallback(
    (next: { term?: Term; filter?: string }) => {
      const sp = new URLSearchParams(params.toString());
      if (next.term != null) sp.set("term", String(next.term));
      if (next.filter != null) {
        sp.delete("source");
        sp.delete("category");
        const [kind, slug] = next.filter.split(":");
        if (slug && (kind === "source" || kind === "category")) sp.set(kind, slug);
      }
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const visible = rows.filter((r) => {
    // Resources without a term (e.g. model papers, notes) show under every term.
    if (showTerms && r.term != null && r.term !== term) return false;
    if (!filter) return true;
    const [kind, slug] = filter.split(":");
    return kind === "source" ? r.sourceSlug === slug : r.categorySlug === slug;
  });

  return (
    <div>
      {showTerms ? (
        <TermTabs labels={strings.terms} active={term} onSelect={(t) => update({ term: t })} groupLabel={strings.term} />
      ) : null}
      {chips.length > 1 ? (
        <FilterChips chips={chips} active={filter} onSelect={(f) => update({ filter: f })} groupLabel={strings.all} />
      ) : null}
      {visible.length > 0 ? (
        <FlatResourceList rows={visible} lang={lang} strings={strings} />
      ) : (
        <EmptyState message={strings.noPapersYet} />
      )}
    </div>
  );
}
