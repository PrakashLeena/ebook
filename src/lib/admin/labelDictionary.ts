import "server-only";

import { connectDb } from "@/lib/db/connect";
import { DictionaryTerm } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { DEFAULT_LABEL_DICTIONARY, type LabelDictionary } from "@/shared/i18n/labels";
import { isLevel, isPart, type L3, type Level, type Part, type Term } from "@/shared/i18n/locales";

const l3 = (v: { ta?: string | null; en?: string | null; si?: string | null }): L3 => ({
  ta: v.ta ?? "",
  en: v.en ?? "",
  si: v.si ?? "",
});

/**
 * The label dictionary with admin edits applied: DictionaryTerm rows (level / part / term /
 * misc grade-N) override the code defaults. Subject / category / source names come from their
 * own documents, which the dictionary editor keeps in sync.
 */
export async function getLabelDictionary(): Promise<LabelDictionary> {
  await connectDb();
  const rows = await DictionaryTerm.find({ group: trusted({ $in: ["level", "part", "term", "misc"] as ("level" | "part" | "term" | "misc")[] }) }).lean();

  const level = { ...DEFAULT_LABEL_DICTIONARY.level };
  const part = { ...DEFAULT_LABEL_DICTIONARY.part };
  const term = { ...DEFAULT_LABEL_DICTIONARY.term };
  const grades = new Map<number, L3>();

  for (const r of rows) {
    const value = l3(r.value);
    if (r.group === "level" && isLevel(r.key)) level[r.key as Level] = value;
    else if (r.group === "part" && isPart(r.key)) part[r.key as Part] = value;
    else if (r.group === "term" && /^term-[123]$/.test(r.key)) term[Number(r.key.slice(5)) as Term] = value;
    else if (r.group === "misc" && /^grade-\d{1,2}$/.test(r.key)) grades.set(Number(r.key.slice(6)), value);
  }

  return {
    level,
    part,
    term,
    grade: (g: number) => grades.get(g) ?? DEFAULT_LABEL_DICTIONARY.grade(g),
  };
}

/** Plain (serialisable) form for the upload form's live preview. */
export type LabelDictionaryData = {
  level: Record<Level, L3>;
  part: Record<Part, L3>;
  term: Record<Term, L3>;
  grade: Record<number, L3>;
};

export async function getLabelDictionaryData(): Promise<LabelDictionaryData> {
  const d = await getLabelDictionary();
  return {
    level: d.level,
    part: d.part,
    term: d.term,
    grade: Object.fromEntries([6, 7, 8, 9, 10, 11].map((g) => [g, d.grade(g)])),
  };
}
