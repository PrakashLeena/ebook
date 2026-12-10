import type { PackageBuilderStrings } from "@/components/package/PackageBuilder";
import type { PackageStatusStrings } from "@/components/package/PackageStatus";
import type { PackageErrorStrings } from "@/components/package/usePackageRequest";
import type { GradeBrowserStrings } from "@/components/resources/GradeBrowser";
import type { RowStrings } from "@/components/resources/ResourceRow";
import type { YearRangeStrings } from "@/components/resources/YearRangeDownload";
import { PRACTICE_STRING_KEYS, type PracticeStrings } from "@/components/practice/strings";

import { TERM } from "./dictionary";
import type { Lang } from "./locales";
import { t } from "./ui";

/** Resolved string bundles handed to client components (so they never import ui.ts). */
export const rowStrings = (lang: Lang): RowStrings => ({
  download: t(lang, "download"),
  buy: t(lang, "buy"),
  free: t(lang, "free"),
  owned: t(lang, "owned"),
  downloadsLeft: t(lang, "downloadsLeft"),
  downloadStarted: t(lang, "downloadStarted"),
  elabAvailable: t(lang, "elabAvailable"),
  preview: t(lang, "preview"),
  newBadge: t(lang, "newBadge"),
});

export const gradeBrowserStrings = (lang: Lang): GradeBrowserStrings => ({
  ...rowStrings(lang),
  all: t(lang, "all"),
  term: t(lang, "term"),
  noPapersYet: t(lang, "noPapersYet"),
  terms: { 1: TERM[1][lang], 2: TERM[2][lang], 3: TERM[3][lang] },
});

/** Status + error messages shared by every ZIP request UI. */
export const packageStatusStrings = (lang: Lang): PackageStatusStrings & PackageErrorStrings => ({
  preparingZip: t(lang, "preparingZip"),
  preparingHint: t(lang, "preparingHint"),
  zipReady: t(lang, "zipReady"),
  downloadAgain: t(lang, "downloadAgain"),
  buySeparately: t(lang, "buySeparately"),
  noFreeInRange: t(lang, "noFreeInRange"),
  buy: t(lang, "buy"),
  filesCount: t(lang, "filesCount"),
  verifyHuman: t(lang, "verifyHuman"),
  narrowRange: t(lang, "narrowRange"),
  tooManyRequests: t(lang, "tooManyRequests"),
  errorGeneric: t(lang, "errorGeneric"),
});

export const yearRangeStrings = (lang: Lang): YearRangeStrings => ({
  ...packageStatusStrings(lang),
  yearRange: t(lang, "yearRange"),
  fromYear: t(lang, "fromYear"),
  toYear: t(lang, "toYear"),
  downloadZip: t(lang, "downloadZip"),
  presets: t(lang, "presets"),
  lastNYears: t(lang, "lastNYears"),
  allYears: t(lang, "allYears"),
  close: t(lang, "close"),
});

export const packageStrings = (lang: Lang): PackageBuilderStrings => ({
  ...packageStatusStrings(lang),
  buildPackage: t(lang, "buildPackage"),
  presets: t(lang, "presets"),
  custom: t(lang, "custom"),
  selectSubjects: t(lang, "selectSubjects"),
  singleYear: t(lang, "singleYear"),
  yearRange: t(lang, "yearRange"),
  year: t(lang, "year"),
  fromYear: t(lang, "fromYear"),
  toYear: t(lang, "toYear"),
  downloadZip: t(lang, "downloadZip"),
  subjectsCount: t(lang, "subjectsCount"),
  close: t(lang, "close"),
});

/** MCQ Practice (docs/18 S5). */
export const practiceStrings = (lang: Lang): PracticeStrings =>
  Object.fromEntries(PRACTICE_STRING_KEYS.map((k) => [k, t(lang, k)])) as PracticeStrings;
