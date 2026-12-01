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
 *          uploads/tmp/{uuid}.{ext}         (lifecycle: 1 day)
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

export const UPLOAD_EXT = { "application/pdf": "pdf", "application/zip": "zip", "image/webp": "webp" } as const;
export type UploadMime = keyof typeof UPLOAD_EXT;

export const TMP_PREFIX = "uploads/tmp/";
export const tmpUploadKey = (uuid: string, mime: UploadMime) => {
  if (!/^[a-f0-9-]{36}$/.test(uuid)) throw new Error("bad uuid");
  return `${TMP_PREFIX}${uuid}.${UPLOAD_EXT[mime]}`;
};

export const isTmpUploadKey = (key: string) => /^uploads\/tmp\/[a-f0-9-]{36}\.(pdf|zip|webp)$/.test(key);

/** Public CDN URL for a free object (each path segment URL-encoded). */
export function publicObjectUrl(baseUrl: string, key: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
