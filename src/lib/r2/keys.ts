/**
 * R2 object keys (docs/04-downloads.md §1). Pure functions — unit-tested.
 * Keys include a content hash so a replaced file gets a new URL and the CDN never serves stale.
 *
 * public:  free/{level}/{subjectSlug}/{medium}/{year|grade-N}/{sha8}-{part}.pdf
 *          covers/{resourceId}-{sha8}.webp
 *          thumbs/{resourceId}-{sha8}.webp  (page-1 preview, docs/09 §B4)
 * private: paid/{resourceId}/{sha8}.pdf
 *          wm/{orderId}/{resourceId}.pdf
 *          bundles/{packageHash}.zip        (lifecycle: 30 days)
 *          elab/{resourceId}/{sha8}/index.html | mobile.html | audio.{ext}  (HTML elaborations)
 *          uploads/tmp/{uuid}.{ext}         (lifecycle: 1 day)
 *          originals/{resourceId}/…          (untouched uploads kept for re-processing, docs/18 S2)
 */
import type { Lang, Level, Part } from "@/shared/i18n/locales";

const SHA_RE = /^[a-f0-9]{64}$/;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const sha8 = (sha256: string) => {
  if (!SHA_RE.test(sha256)) throw new Error("sha256 must be 64 lowercase hex chars");
  return sha256.slice(0, 8);
};

const assertId = (id: string) => {
  if (!OBJECT_ID_RE.test(id)) throw new Error("expected a 24-char hex ObjectId");
  return id;
};

/** Order ids ("EB-…", "admin-grant:<id>") made safe for a key segment. */
export const keySegment = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 80);

export function freeKey(input: {
  level: Level;
  subjectSlug: string;
  medium: Lang;
  year?: number;
  grade?: number;
  sha256: string;
  part: Part;
}): string {
  if (!SLUG_RE.test(input.subjectSlug)) throw new Error("bad subject slug");
  const when = input.year != null ? String(input.year) : input.grade != null ? `grade-${input.grade}` : "undated";
  return `free/${input.level}/${input.subjectSlug}/${input.medium}/${when}/${sha8(input.sha256)}-${input.part}.pdf`;
}

export const paidKey = (resourceId: string, sha256: string) => `paid/${assertId(resourceId)}/${sha8(sha256)}.pdf`;

export const paidPagePrefix = (resourceId: string, sha256: string) =>
  `pages/${assertId(resourceId)}/${sha8(sha256)}/`;

export const paidPageKey = (prefix: string, page: number, width: 800 | 1400) => {
  if (!/^pages\/[a-f\d]{24}\/[a-f0-9]{8}\/$/.test(prefix)) throw new Error("bad page prefix");
  if (!Number.isInteger(page) || page < 1 || page > 100_000) throw new Error("bad page number");
  return `${prefix}${page}-${width}.webp`;
};

export const coverKey = (resourceId: string, sha256: string) => `covers/${assertId(resourceId)}-${sha8(sha256)}.webp`;

export const thumbKey = (resourceId: string, sha256: string) => `thumbs/${assertId(resourceId)}-${sha8(sha256)}.webp`;

export const watermarkKey = (orderId: string, resourceId: string) => `wm/${keySegment(orderId)}/${assertId(resourceId)}.pdf`;

export const bundleKey = (packageHash: string) => {
  if (!SHA_RE.test(packageHash)) throw new Error("bad package hash");
  return `bundles/${packageHash}.zip`;
};

/** HTML elaborations (docs/15 P1.3): the processed page, the optional phone page, the narration. */
export const elabHtmlKey = (resourceId: string, sha256: string, which: "index" | "mobile") =>
  `elab/${assertId(resourceId)}/${sha8(sha256)}/${which}.html`;

export const ELAB_AUDIO_EXTS = ["m4a", "mp3", "aac", "ogg"] as const;
export type ElabAudioExt = (typeof ELAB_AUDIO_EXTS)[number];
export const elabAudioKey = (resourceId: string, sha256: string, ext: ElabAudioExt) => {
  if (!(ELAB_AUDIO_EXTS as readonly string[]).includes(ext)) throw new Error("bad audio extension");
  return `elab/${assertId(resourceId)}/${sha8(sha256)}/audio.${ext}`;
};

export const UPLOAD_EXT = {
  "application/pdf": "pdf",
  "application/zip": "zip",
  "image/webp": "webp",
  "text/html": "html",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
} as const;
export type UploadMime = keyof typeof UPLOAD_EXT;

export const TMP_PREFIX = "uploads/tmp/";
export const tmpUploadKey = (uuid: string, mime: UploadMime) => {
  if (!/^[a-f0-9-]{36}$/.test(uuid)) throw new Error("bad uuid");
  return `${TMP_PREFIX}${uuid}.${UPLOAD_EXT[mime]}`;
};

export const isTmpUploadKey = (key: string) => /^uploads\/tmp\/[a-f0-9-]{36}\.(pdf|zip|webp|html|m4a|mp3|aac|ogg)$/.test(key);

/** Audio MIME of an uploaded narration, from its tmp key's extension. */
export const AUDIO_MIME_BY_EXT = { m4a: "audio/mp4", mp3: "audio/mpeg", aac: "audio/aac", ogg: "audio/ogg" } as const satisfies Record<ElabAudioExt, string>;

/** Public CDN URL for a free object (each path segment URL-encoded). */
export function publicObjectUrl(baseUrl: string, key: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** Folders that belong to exactly one resource (hard delete lists + removes everything inside). */
export const resourceFolders = (resourceId: string) => ({
  elab: `elab/${assertId(resourceId)}/`,
  originals: `originals/${assertId(resourceId)}/`,
  pages: `pages/${assertId(resourceId)}/`,
  /** public bucket (docs/19 T5 page images) */
  previews: `previews/${assertId(resourceId)}/`,
});

/** Untouched upload of a free PDF (private), the source for (re-)branding (docs/18 S2). */
/** Page images of a public PDF (docs/19 T5): previews/{id}/{sha8}/ — new sha8 per file version. */
export const previewPrefix = (resourceId: string, sha256: string) => `previews/${assertId(resourceId)}/${sha8(sha256)}/`;
export const previewKey = (prefix: string, page: number, width: 1000 | 480) => {
  if (!/^previews\/[a-f\d]{24}\/[a-f0-9]{8}\/$/.test(prefix) || !Number.isInteger(page) || page < 1) throw new Error("bad preview key");
  return `${prefix}${page}${width === 480 ? "-480" : ""}.webp`;
};
/** `attachment` so a direct CDN link downloads instead of opening; ASCII name. */
export const attachmentDisposition = (slug: string) => `attachment; filename="SL-Book_${slug.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 150)}.pdf"`;

export const originalKey = (resourceId: string, sha256: string) => `originals/${assertId(resourceId)}/${sha8(sha256)}.pdf`;
