import "server-only";

import { createHash } from "node:crypto";

import { PDFDocument } from "pdf-lib";

import { matchesAudioMagic } from "@/lib/elaborations/audio";

import type { BucketKind } from "./client";
import { isTmpUploadKey, type UploadMime } from "./keys";
import { copyObject, deleteObject, getObjectStream, headObject, IMMUTABLE_CACHE, readHeadBytes } from "./objects";

/** File signatures checked against the first bytes of an upload. */
export function matchesMagic(bytes: Uint8Array, mime: UploadMime): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  switch (mime) {
    case "application/pdf":
      return ascii(0, 5) === "%PDF-";
    case "application/zip":
      return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "text/html":
      return bytes.length > 0 && !bytes.includes(0); // full UTF-8 + structure checks in elaborations/finalise
    case "audio/mp4":
      return matchesAudioMagic(bytes, "m4a");
    case "audio/mpeg":
      return matchesAudioMagic(bytes, "mp3");
    case "audio/aac":
      return matchesAudioMagic(bytes, "aac");
    case "audio/ogg":
      return matchesAudioMagic(bytes, "ogg");
  }
}

export class UploadError extends Error {
  constructor(public readonly reason: "bad-key" | "missing" | "size-mismatch" | "bad-signature" | "hash-mismatch") {
    super(reason);
    this.name = "UploadError";
  }
}

/** Files up to this size are fully read once to count PDF pages; larger ones are only hashed. */
const PAGE_COUNT_MAX_BYTES = 30 * 1024 * 1024;

/** Stream the object once: sha256 always, page count for PDFs up to 30 MB. */
async function inspect(key: string, size: number, mime: UploadMime): Promise<{ sha256: string; pages?: number }> {
  const hash = createHash("sha256");
  const keep = mime === "application/pdf" && size <= PAGE_COUNT_MAX_BYTES;
  const chunks: Buffer[] = [];
  for await (const chunk of await getObjectStream("private", key)) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    hash.update(buf);
    if (keep) chunks.push(buf);
  }
  let pages: number | undefined;
  if (keep) {
    try {
      pages = (await PDFDocument.load(Buffer.concat(chunks), { ignoreEncryption: true, updateMetadata: false })).getPageCount();
    } catch {
      pages = undefined; // unusual PDFs still upload; page count is optional
    }
  }
  return { sha256: hash.digest("hex"), pages };
}

/**
 * Move a presigned upload from uploads/tmp/ (private bucket) to its final place
 * (docs/04-downloads.md §2): HeadObject → size → magic bytes → server-side sha256 (must match
 * what the browser computed) → CopyObject → delete tmp. Free files get immutable cache headers.
 */
export async function finaliseUpload(input: {
  tmpKey: string;
  expectedSize: number;
  expectedSha256: string;
  mime: UploadMime;
  target: { bucket: BucketKind; key: string };
}): Promise<{ size: number; pages?: number }> {
  if (!isTmpUploadKey(input.tmpKey)) throw new UploadError("bad-key");

  const head = await headObject("private", input.tmpKey);
  if (!head) throw new UploadError("missing");
  const reject = async (reason: UploadError["reason"]) => {
    await deleteObject("private", input.tmpKey);
    throw new UploadError(reason);
  };
  if (head.size !== input.expectedSize) return reject("size-mismatch");

  const magic = await readHeadBytes("private", input.tmpKey, 12);
  if (!matchesMagic(magic, input.mime)) return reject("bad-signature");

  const { sha256, pages } = await inspect(input.tmpKey, head.size, input.mime);
  if (sha256 !== input.expectedSha256.toLowerCase()) return reject("hash-mismatch");

  await copyObject({ bucket: "private", key: input.tmpKey }, input.target, {
    contentType: input.mime,
    cacheControl: input.target.bucket === "public" ? IMMUTABLE_CACHE : "private, no-store",
  });
  await deleteObject("private", input.tmpKey);
  return { size: head.size, pages };
}
