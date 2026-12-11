import { parseFileName } from "@/lib/admin/filenameParser";
import { MAX_HTML_BYTES, MAX_UPLOAD_BYTES } from "@/lib/validation/upload.schema";

/**
 * Bulk upload for Elaborations (docs/20 U3) — pure, client-safe, unit-tested.
 *   X.html = desktop page · X (mobile).html = phone page · X.m4a|mp3|aac|ogg = audio · X.pdf = a PDF elaboration.
 * Files with the same base name form one elaboration; a PDF is always its own group.
 */
export type ElabBulkFormat = "html-video" | "html-notes" | "pdf";
export type NamedFile = { name: string; size: number };
export type ElabGroup<T extends NamedFile> = {
  key: string;
  base: string;
  year?: number;
  html?: T;
  mobile?: T;
  audio?: T;
  pdf?: T;
  /** Guessed from the files; the admin can change it. */
  format: ElabBulkFormat | null;
};

const AUDIO_EXT = new Set(["m4a", "mp3", "aac", "ogg"]);
const MOBILE_SUFFIX = /[\s_-]*[([]?\s*mobile\s*[)\]]?$/i;

const extOf = (name: string) => name.toLowerCase().split(".").pop() ?? "";
const stem = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, "").trim();

export function groupElabFiles<T extends NamedFile>(files: readonly T[]): { groups: ElabGroup<T>[]; rejected: T[] } {
  const map = new Map<string, ElabGroup<T>>();
  const rejected: T[] = [];
  const slot = (base: string, pdf: boolean) => {
    const key = `${base.toLowerCase()}${pdf ? "::pdf" : ""}`;
    let g = map.get(key);
    if (!g) {
      g = { key, base, year: parseFileName(base).year, format: null };
      map.set(key, g);
    }
    return g;
  };

  for (const file of files) {
    const ext = extOf(file.name);
    if (ext === "html" || ext === "htm") {
      const s = stem(file.name);
      const isMobile = MOBILE_SUFFIX.test(s) && s.replace(MOBILE_SUFFIX, "").trim() !== "";
      const g = slot(isMobile ? s.replace(MOBILE_SUFFIX, "").trim() : s, false);
      if (isMobile) g.mobile = file;
      else g.html = file;
    } else if (AUDIO_EXT.has(ext)) {
      slot(stem(file.name), false).audio = file;
    } else if (ext === "pdf") {
      slot(stem(file.name), true).pdf = file;
    } else {
      rejected.push(file);
    }
  }

  const groups = [...map.values()];
  for (const g of groups) g.format = g.pdf ? "pdf" : g.html && g.audio ? "html-video" : g.html ? "html-notes" : g.audio ? "html-video" : g.mobile ? "html-notes" : null;
  return { groups, rejected };
}

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

/** Why a group cannot be uploaded as `format` (empty = fine). Mirrors the server schema (createElaborationSchema). */
export function groupProblems<T extends NamedFile>(g: ElabGroup<T>, format: ElabBulkFormat): string[] {
  const out: string[] = [];
  if (format === "pdf") {
    if (!g.pdf) out.push("This format needs a PDF file.");
    if (g.html || g.audio || g.mobile) out.push("HTML and audio files are not used for a PDF elaboration.");
    return out;
  }
  if (g.pdf) out.push("A PDF cannot be uploaded as HTML.");
  if (!g.html) out.push(g.mobile ? "The mobile page needs the desktop HTML file with the same name." : "Audio needs the matching HTML file with the same name.");
  if (format === "html-video" && !g.audio) out.push("A chalkboard video needs an audio file (.m4a, .mp3, .aac or .ogg).");
  if (format === "html-notes" && g.audio) out.push("Notes are one HTML file — remove the audio or choose Chalkboard (HTML + audio).");
  if (format === "html-notes" && g.mobile) out.push("Notes have no mobile page — choose Chalkboard or remove the (mobile) file.");
  for (const h of [g.html, g.mobile]) if (h && h.size > MAX_HTML_BYTES) out.push(`${h.name}: HTML files must be 2 MB or smaller.`);
  if (g.audio && g.audio.size > MAX_UPLOAD_BYTES) out.push(`${g.audio.name}: audio must be ${mb(MAX_UPLOAD_BYTES)} or smaller.`);
  return out;
}
