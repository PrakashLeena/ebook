import "server-only";

import { createHash } from "node:crypto";

import { publicEnv } from "@/lib/env.public";
import type { BucketKind } from "@/lib/r2/client";
import { originalKey } from "@/lib/r2/keys";
import { copyObject, getObjectBytes, headObject, IMMUTABLE_CACHE, putObject } from "@/lib/r2/objects";
import { SITE_NAME } from "@/shared/brand";
import type { L3, Lang } from "@/shared/i18n/locales";
import { absoluteUrl, resourceUrl } from "@/shared/urls";

import { BRAND_FOOTER, brandPdf, BrandSkip } from "./brand";

/** Larger files are served unbranded (pdf-lib holds the whole file in memory). */
export const BRAND_MAX_BYTES = 80 * 1024 * 1024;

export type BrandStatus = "branded" | "skipped-encrypted" | "skipped-corrupt" | "skipped-empty" | "skipped-too-large";

export type PublishedFree = {
  key: string;
  size: number;
  sha256: string;
  originalKey: string;
  originalSha256: string;
  brandStatus: BrandStatus;
  /** Shown to the admin when the file could not be branded. */
  warning?: string;
};

const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export const siteHost = () => new URL(publicEnv.NEXT_PUBLIC_SITE_URL).hostname;

/** The paper page every branded PDF links to. */
export const paperLink = (medium: Lang, slug: string) =>
  absoluteUrl(publicEnv.NEXT_PUBLIC_SITE_URL, resourceUrl({ medium, slug, isPaid: false }));

export function brandMeta(input: { title: L3; medium: Lang; subject: L3; year?: number | null; part: string }) {
  const keywords = [
    input.subject.en,
    input.subject[input.medium],
    input.year != null ? String(input.year) : "",
    input.part === "marking-scheme" ? "marking scheme" : "past paper",
    "PDF",
    "free",
    SITE_NAME,
  ].filter((k, i, all) => k && all.indexOf(k) === i);
  return {
    title: input.title[input.medium] || input.title.en,
    subject: input.title.en,
    keywords,
    author: SITE_NAME,
    creator: siteHost(),
  };
}

/**
 * docs/18 S2: take the untouched PDF at `source`, keep it in the private bucket under
 * originals/{id}/{sha8}.pdf, stamp the website line + link + metadata, and store the result in the
 * public bucket at `keyFor(sha256 of the branded bytes)` (new hash → new URL → CDN-cache safe).
 * Encrypted / corrupt / huge files are published unbranded with a warning — never rejected.
 */
export async function publishFreePdf(input: {
  id: string;
  source: { bucket: BucketKind; key: string };
  keyFor: (sha256: string) => string;
  medium: Lang;
  slug: string;
  meta: ReturnType<typeof brandMeta>;
}): Promise<PublishedFree> {
  const head = await headObject(input.source.bucket, input.source.key);
  if (!head) throw new Error(`source PDF missing: ${input.source.key}`);

  const original = await getObjectBytes(input.source.bucket, input.source.key);
  const originalSha = sha256Hex(original);
  let result: { bytes: Uint8Array; status: BrandStatus };

  if (head.size > BRAND_MAX_BYTES) {
    result = { bytes: original, status: "skipped-too-large" };
  } else {
    try {
      const out = await brandPdf(original, {
        text: BRAND_FOOTER(siteHost()),
        url: paperLink(input.medium, input.slug),
        meta: input.meta,
      });
      result = { bytes: out.bytes, status: "branded" };
    } catch (err) {
      if (!(err instanceof BrandSkip)) throw err;
      result = { bytes: original, status: `skipped-${err.reason}` };
    }
  }

  // Keep the untouched upload (private) unless the source already is that object.
  const origKey = originalKey(input.id, originalSha);
  if (!(input.source.bucket === "private" && input.source.key === origKey)) {
    await copyObject(input.source, { bucket: "private", key: origKey }, { contentType: "application/pdf", cacheControl: "private, no-store" });
  }

  const sha256 = sha256Hex(result.bytes);
  const key = input.keyFor(sha256);
  await putObject("public", key, result.bytes, { contentType: "application/pdf", cacheControl: IMMUTABLE_CACHE });

  const warning =
    result.status === "branded"
      ? undefined
      : {
          "skipped-encrypted": "This PDF is encrypted, so the website line could not be added (published as uploaded).",
          "skipped-corrupt": "This PDF could not be parsed, so the website line could not be added (published as uploaded).",
          "skipped-empty": "This PDF has no pages, so the website line could not be added.",
          "skipped-too-large": `This PDF is over ${BRAND_MAX_BYTES / 1024 / 1024} MB, so the website line was not added (published as uploaded).`,
        }[result.status];

  return { key, size: result.bytes.byteLength, sha256, originalKey: origKey, originalSha256: originalSha, brandStatus: result.status, ...(warning ? { warning } : {}) };
}
