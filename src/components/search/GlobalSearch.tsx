"use client";

import { BookOpen, FileText, GraduationCap, History, LoaderCircle, NotebookPen, PlayCircle, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { SearchDoc, SearchEngine, SearchGroup } from "@/shared/search";

export type SearchLabels = {
  placeholder: string;
  label: string;
  groups: Record<SearchGroup, string>;
  seeAll: string;
  noResults: string;
  recent: string;
  loading: string;
  clear: string;
  free: string;
};

type Loaded = { engine: SearchEngine; mod: typeof import("@/shared/search") };

/** One index + engine per language per page; minisearch itself is loaded only on first focus. */
const engines = new Map<string, Promise<Loaded>>();
export function loadEngine(lang: string): Promise<Loaded> {
  let p = engines.get(lang);
  if (!p) {
    p = Promise.all([import("@/shared/search"), fetch(`/api/search-index?lang=${lang}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("index"))))]).then(
      ([mod, index]) => ({ mod, engine: mod.buildSearchEngine(index) }),
    );
    p.catch(() => engines.delete(lang)); // retry on next focus
    engines.set(lang, p);
  }
  return p;
}

const LANG_RE = /^\/(ta|en|si)\//;
const SAVED_LANG_RE = /(?:^|;\s*)ebook_lang=(ta|en|si)(?:;|$)/;

/**
 * Root-page search (docs/20 U6): no medium in the URL. With a saved `ebook_lang` cookie it is that
 * medium's index; without one it loads all three (one small JSON each, on first focus) and merges
 * the hits rank by rank, so every result keeps its own /[lang]/… link.
 */
function loadAll(): Promise<Loaded> {
  const saved = SAVED_LANG_RE.exec(document.cookie)?.[1];
  const langs = saved ? [saved] : ["ta", "en", "si"];
  return Promise.all(langs.map(loadEngine)).then((ls) => {
    if (ls.length === 1) return ls[0];
    const engine: SearchEngine = {
      size: ls.reduce((n, l) => n + l.engine.size, 0),
      search(q) {
        const lists = ls.map((l) => l.engine.search(q));
        const out: SearchDoc[] = [];
        const seen = new Set<string>();
        for (let i = 0; lists.some((l) => i < l.length); i++) {
          for (const l of lists) {
            const d = l[i];
            if (d && !seen.has(d.u)) {
              seen.add(d.u);
              out.push(d);
            }
          }
        }
        return out;
      },
    };
    return { mod: ls[0].mod, engine };
  });
}

export function DocIcon({ doc }: { doc: SearchDoc }) {
  const Icon = doc.g === "e" ? (doc.v === "v" ? PlayCircle : NotebookPen) : doc.g === "b" ? BookOpen : doc.g === "s" ? GraduationCap : FileText;
  return <Icon aria-hidden size={16} className="shrink-0 text-ink-2" />;
}

export function DocChip({ doc, free }: { doc: SearchDoc; free: string }) {
  if (doc.g === "s" || doc.c == null || doc.c === "") return null;
  const isFree = doc.c === "free";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${isFree ? "bg-free/10 text-free" : "bg-paid/10 text-paid"}`}>{isFree ? free : doc.c}</span>;
}

/** `lang="all"` = the root page: any medium (see loadAll). `panelUp` opens the list above the field (bottom of a zero-scroll page). */
type Props = { lang: string; variant: "header" | "strip"; labels: SearchLabels; panelUp?: boolean };

/**
 * Global search (docs/16 N1): desktop — compact field in the header (360 → 480px on focus);
 * phones / tablets — full-width 44px field under the header. The index (all published papers,
 * elaborations, books, subjects in this medium) loads on first focus; matching runs locally
 * (minisearch: prefix + 1-typo fuzzy, Tamil / Sinhala / Tanglish / Singlish keywords).
 * ARIA combobox with ↑ ↓ Enter Esc; recent searches in localStorage.
 */
export function GlobalSearch({ lang, variant, labels, panelUp = false }: Props) {
  const router = useRouter();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);

  function warm() {
    setOpen(true);
    if (loaded) return;
    (lang === "all" ? loadAll() : loadEngine(lang)).then(
      (l) => {
        setLoaded(l);
        setFailed(false);
        setRecent(l.mod.recentSearches());
      },
      () => setFailed(true),
    );
  }

  const groups = useMemo(() => (loaded && q.trim() ? loaded.mod.groupResults(loaded.engine.search(q), 8) : []), [loaded, q]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  // The full results page is per medium: on the root page use the best match's medium (else the saved one / English).
  const seeAllLang = lang === "all" ? (LANG_RE.exec(flat[0]?.u ?? "")?.[1] ?? (typeof document === "undefined" ? undefined : SAVED_LANG_RE.exec(document.cookie)?.[1]) ?? "en") : lang;
  const seeAllHref = `/${seeAllLang}/search?q=${encodeURIComponent(q.trim())}`;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function go(href: string) {
    loaded?.mod.rememberSearch(q);
    setOpen(false);
    input.current?.blur();
    router.push(href);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(flat.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && flat[active]) go(flat[active].u);
      else if (q.trim()) go(seeAllHref);
    } else if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    }
  }

  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-o${i}`;
  const showPanel = open && (q.trim() !== "" || recent.length > 0 || (!loaded && !failed));
  let n = -1;

  return (
    <div ref={root} className={`relative ${variant === "header" ? "w-[360px] transition-[width] duration-200 focus-within:w-[480px] motion-reduce:transition-none" : "w-full"}`}>
      <label htmlFor={`${id}-q`} className="sr-only">
        {labels.label}
      </label>
      <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-card px-3.5 shadow-sm focus-within:border-ink-2 focus-within:ring-2 focus-within:ring-focus/40">
        <Search aria-hidden size={18} className="shrink-0 text-ink-2" />
        <input
          ref={input}
          id={`${id}-q`}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={120}
          placeholder={labels.placeholder}
          value={q}
          onFocus={warm}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKey}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-2/80 [&::-webkit-search-cancel-button]:hidden"
        />
        {q ? (
          <button type="button" aria-label={labels.clear} onClick={() => (setQ(""), input.current?.focus())} className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-paper">
            <X aria-hidden size={16} />
          </button>
        ) : null}
      </div>
      {showPanel ? (
        <div
          id={listId}
          role="listbox"
          aria-label={labels.label}
          className={`absolute z-40 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-lg ${
            panelUp ? "bottom-full mb-1.5 max-h-[55dvh]" : "top-full mt-1.5 max-h-[70dvh]"
          } ${variant === "header" ? "right-0 w-[min(560px,90vw)]" : "inset-x-0"}`}
        >
          {!loaded ? (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-ink-2">
              {failed ? labels.noResults : <><LoaderCircle aria-hidden size={16} className="animate-spin motion-reduce:animate-none" />{labels.loading}</>}
            </p>
          ) : !q.trim() ? (
            <div role="group" aria-label={labels.recent}>
              <p className="px-3 pt-1.5 pb-1 text-xs font-bold text-ink-2">{labels.recent}</p>
              {recent.map((r) => (
                <button key={r} type="button" role="option" aria-selected={false} onClick={() => (setQ(r), input.current?.focus())} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-paper">
                  <History aria-hidden size={15} className="text-ink-2" />
                  {r}
                </button>
              ))}
            </div>
          ) : flat.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink-2">{labels.noResults}</p>
          ) : (
            <>
              {groups.map((g) => (
                <div key={g.group} role="group" aria-label={labels.groups[g.group]}>
                  <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-ink-2 uppercase">{labels.groups[g.group]}</p>
                  {g.items.map((doc) => {
                    n++;
                    const i = n;
                    return (
                      <a
                        key={doc.i}
                        id={optionId(i)}
                        role="option"
                        aria-selected={i === active}
                        href={doc.u}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                          e.preventDefault();
                          go(doc.u);
                        }}
                        onMouseEnter={() => setActive(i)}
                        className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm ${i === active ? "bg-paper" : ""}`}
                      >
                        <DocIcon doc={doc} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{doc.t}</span>
                        {lang === "all" ? <span className="shrink-0 rounded bg-paper px-1 text-[10px] font-bold text-ink-2 uppercase">{LANG_RE.exec(doc.u)?.[1]}</span> : null}
                        {doc.y && !doc.t.includes(String(doc.y)) ? <span className="shrink-0 text-xs text-ink-2">{doc.y}</span> : null}
                        <DocChip doc={doc} free={labels.free} />
                      </a>
                    );
                  })}
                </div>
              ))}
              <a
                href={seeAllHref}
                onClick={(e) => {
                  e.preventDefault();
                  go(seeAllHref);
                }}
                className="mt-1 flex min-h-11 items-center justify-center rounded-lg border-t border-line text-sm font-bold text-ink hover:bg-paper"
              >
                {labels.seeAll}
              </a>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
