"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import type { SearchDoc, SearchGroup } from "@/shared/search";

import { DocChip, DocIcon, loadEngine, type SearchLabels } from "./GlobalSearch";

/** "See all results" (docs/16 N1): every match, grouped, up to 50 per group. */
export function SearchResultsPage({ lang, q, labels }: { lang: string; q: string; labels: SearchLabels }) {
  const [groups, setGroups] = useState<{ group: SearchGroup; items: SearchDoc[] }[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadEngine(lang).then(
      ({ engine, mod }) => {
        if (!live) return;
        if (q) mod.rememberSearch(q);
        setGroups(q ? mod.groupResults(engine.search(q), 50) : []);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [lang, q]);

  if (failed || (groups && groups.length === 0)) return <p className="py-6 text-ink-2">{labels.noResults}</p>;
  if (!groups)
    return (
      <p className="flex items-center gap-2 py-6 text-ink-2">
        <LoaderCircle aria-hidden size={16} className="animate-spin motion-reduce:animate-none" />
        {labels.loading}
      </p>
    );
  return (
    <div className="grid gap-5">
      {groups.map((g) => (
        <section key={g.group} aria-labelledby={`sr-${g.group}`}>
          <h2 id={`sr-${g.group}`} className="mb-1.5 text-sm font-bold text-ink-2 uppercase">
            {labels.groups[g.group]} · {g.items.length}
          </h2>
          <ul className="grid gap-1.5">
            {g.items.map((doc) => (
              <li key={doc.i}>
                <a href={doc.u} className="card row-lift flex min-h-12 items-center gap-2.5 px-3.5 text-sm">
                  <DocIcon doc={doc} />
                  <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{doc.t}</span>
                  <DocChip doc={doc} free={labels.free} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
