/**
 * Global search (docs/16 N1, docs/15 P4): index payload shape and the matching engine.
 * Pure — used by the client search box, the /[lang]/search page and unit tests.
 *
 * The server sends one compact JSON per language (`SearchIndex`); subject keywords (names in all
 * three languages + Tanglish / Singlish forms from src/config/seo.ts) are stored once per subject
 * and expanded here, so the payload stays small.
 */
import MiniSearch, { type SearchResult } from "minisearch";

/** p = past paper (free), e = elaboration, b = book (paid), s = subject page. */
export type SearchGroup = "p" | "e" | "b" | "s";
export const SEARCH_GROUPS: SearchGroup[] = ["p", "e", "b", "s"];

export type SearchDoc = {
  /** id (resource id, or `s:<subjectId>`) */
  i: string;
  /** url */
  u: string;
  g: SearchGroup;
  /** title in the page language */
  t: string;
  /** English title (people type English names in every medium) */
  e?: string;
  /** subject id → keywords in `SearchIndex.k` */
  s?: string;
  /** extra words: level, stream, grade, term, part, category, medium */
  w?: string;
  y?: number;
  /** chip: "free", a price ("Rs. 500"), or "" */
  c?: string;
  /** elaboration kind: n = notes, v = video */
  v?: "n" | "v";
};

export type SearchIndex = { v: 1; lang: string; k: Record<string, string>; d: SearchDoc[] };

type Row = SearchDoc & { id: string; kw: string; ys: string };

export type SearchEngine = { search: (q: string) => SearchDoc[]; size: number };

/** Lowercase, strip Latin diacritics; keep Tamil / Sinhala marks (they are part of the letters). */
export function normalise(term: string): string {
  return term
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFC");
}

const STOP = new Set(["past", "paper", "papers", "pdf", "download", "free", "the", "of", "and"]);

export function buildSearchEngine(index: SearchIndex): SearchEngine {
  const ms = new MiniSearch<Row>({
    fields: ["t", "e", "kw", "w", "ys"],
    storeFields: [],
    processTerm: (term) => {
      const n = normalise(term);
      return n.length === 0 ? null : n;
    },
    searchOptions: {
      boost: { t: 3, e: 2.5, kw: 2, w: 1.2, ys: 1.5 },
      prefix: (term) => term.length >= 2,
      fuzzy: (term) => (term.length >= 4 && !/^\d+$/.test(term) ? 1 : false),
      combineWith: "AND",
      processTerm: (term) => {
        const n = normalise(term);
        return n.length === 0 || STOP.has(n) ? null : n;
      },
    },
  });
  const rows: Row[] = index.d.map((d) => ({ ...d, id: d.i, kw: d.s ? (index.k[d.s] ?? "") : "", ys: d.y != null ? String(d.y) : "" }));
  ms.addAll(rows);
  const byId = new Map(rows.map((r) => [r.id, r as SearchDoc]));
  const toDocs = (hits: SearchResult[]) => hits.map((h) => byId.get(String(h.id))).filter((d): d is SearchDoc => d != null);
  return {
    size: rows.length,
    search(q: string) {
      const query = q.trim().slice(0, 120);
      if (!query) return [];
      const strict = ms.search(query);
      // Every word must match; if nothing does, fall back to "any word" so typos in one word still help.
      return toDocs(strict.length ? strict : ms.search(query, { combineWith: "OR" }));
    },
  };
}

/** Results grouped (Past papers · Elaborations · Books · Subjects), at most `max` per group. */
export function groupResults(docs: SearchDoc[], max = 8): { group: SearchGroup; items: SearchDoc[] }[] {
  return SEARCH_GROUPS.map((group) => ({ group, items: docs.filter((d) => d.g === group).slice(0, max) })).filter((g) => g.items.length > 0);
}

// ── Recent searches (localStorage; optional) ────────────────────────────────────────────────

const RECENT_KEY = "slb_recent_search";

export function recentSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function rememberSearch(q: string) {
  const query = q.trim().slice(0, 80);
  if (query.length < 2) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([query, ...recentSearches().filter((r) => r !== query)].slice(0, 6)));
  } catch {
    // storage blocked
  }
}
