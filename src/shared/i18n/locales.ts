/**
 * Shared enums used by Mongoose models, Zod schemas, web, and mobile.
 * Lang doubles as the paper medium: /ta shows Tamil UI and Tamil-medium resources.
 */

export const LANGS = ["ta", "en", "si"] as const; // also = medium
export const LEVELS = ["al", "ol", "grade"] as const;
export const STREAMS = ["bio-maths", "tech", "commerce", "arts", "common"] as const;
export const GRADES = [6, 7, 8, 9, 10] as const;
export const TERMS = [1, 2, 3] as const;
export const PARTS = ["full", "part-1", "part-2", "part-3", "marking-scheme", "answers"] as const;
export const SOURCE_TYPES = ["doe", "province", "zone", "school", "fwc", "university", "author", "other"] as const;

export const SYLLABI = ["old", "new"] as const;
export const RESOURCE_STATUSES = ["draft", "published", "archived"] as const;
export const BUCKETS = ["public", "private"] as const;
export const RESOURCE_MIMES = ["application/pdf", "application/zip", "text/html", "video/mp4"] as const;
/** How a resource is shown (docs/13 B2): PDF (page-image reader / download), interactive HTML
 *  notes, HTML chalkboard animation + audio, or an MP4 video. */
export const RESOURCE_FORMATS = ["pdf", "html-notes", "html-video", "mp4"] as const;
export const AUDIO_MIMES = ["audio/mp4", "audio/mpeg", "audio/aac", "audio/ogg"] as const;
export const ORDER_STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED", "CHARGEDBACK", "REFUNDED"] as const;
export const DICTIONARY_GROUPS = ["level", "stream", "category", "part", "term", "source", "subject", "misc"] as const;
export const DOWNLOAD_KINDS = ["single", "package"] as const;
export const ROLES = ["USER", "ADMIN"] as const;
/** O/L subject list grouping (docs/03-ui-design.md: "Core subjects" / "Basket subjects"). */
export const SUBJECT_GROUPS = ["core", "basket"] as const;

/** Grade 11 term papers live under O/L (docs/01-architecture.md §2.7). */
export const OL_GRADE = 11;

export type Lang = (typeof LANGS)[number];
export type Level = (typeof LEVELS)[number];
export type Stream = (typeof STREAMS)[number];
export type Grade = (typeof GRADES)[number];
export type Term = (typeof TERMS)[number];
export type Part = (typeof PARTS)[number];
export type SourceType = (typeof SOURCE_TYPES)[number];
export type Syllabus = (typeof SYLLABI)[number];
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];
export type Bucket = (typeof BUCKETS)[number];
export type ResourceMime = (typeof RESOURCE_MIMES)[number];
export type ResourceFormat = (typeof RESOURCE_FORMATS)[number];
export type AudioMime = (typeof AUDIO_MIMES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type DictionaryGroup = (typeof DICTIONARY_GROUPS)[number];
export type DownloadKind = (typeof DOWNLOAD_KINDS)[number];
export type Role = (typeof ROLES)[number];
export type SubjectGroup = (typeof SUBJECT_GROUPS)[number];

/** A string in all three languages. */
export type L3 = { ta: string; en: string; si: string };

/** <html lang> / hreflang value per UI language. */
export const HTML_LANG: Record<Lang, string> = { ta: "ta-LK", en: "en-LK", si: "si-LK" };

const includes = <T extends readonly unknown[]>(list: T, value: unknown): value is T[number] =>
  (list as readonly unknown[]).includes(value);

export const isLang = (v: unknown): v is Lang => includes(LANGS, v);
export const isLevel = (v: unknown): v is Level => includes(LEVELS, v);
export const isStream = (v: unknown): v is Stream => includes(STREAMS, v);
export const isGrade = (v: unknown): v is Grade => includes(GRADES, v);
export const isTerm = (v: unknown): v is Term => includes(TERMS, v);
export const isPart = (v: unknown): v is Part => includes(PARTS, v);
