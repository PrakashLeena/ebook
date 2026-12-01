import type { Part, Term } from "@/shared/i18n/locales";

/**
 * Bulk-upload filename parser (docs/07-admin.md §3) — pure, unit-tested.
 *   (\d{4}) → year · ms|marking → marking-scheme · p1|part 1|mcq → part-1 · p2|part 2|essay → part-2
 *   p3|part 3 → part-3 · ans|answer → answers · t1|term 1 → term 1 (also t2, t3)
 * Anything not recognised is left for the admin to pick from a dropdown.
 */
export type ParsedName = { year?: number; part?: Part; term?: Term };

export function parseFileName(fileName: string, now: Date = new Date()): ParsedName {
  const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, "").toLowerCase();
  // Treat _ - . and spaces as word boundaries ("physics_2022_p1" → "physics 2022 p1").
  const s = ` ${base.replace(/[_\-.\s]+/g, " ")} `;
  const out: ParsedName = {};

  const maxYear = now.getUTCFullYear() + 1;
  for (const m of s.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) {
    const y = Number(m[1]);
    if (y >= 1990 && y <= maxYear) {
      out.year = y;
      break;
    }
  }

  if (/ (ms|marking|marking ?scheme|mark ?scheme) /.test(s)) out.part = "marking-scheme";
  else if (/ (ans|answers?) /.test(s)) out.part = "answers";
  else if (/ (p ?1|part ?1|part ?i|mcq) /.test(s)) out.part = "part-1";
  else if (/ (p ?2|part ?2|part ?ii|essay|structured) /.test(s)) out.part = "part-2";
  else if (/ (p ?3|part ?3|part ?iii) /.test(s)) out.part = "part-3";

  const term = / (?:t|term) ?([123]) /.exec(s);
  if (term) out.term = Number(term[1]) as Term;

  return out;
}
