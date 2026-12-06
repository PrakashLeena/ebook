import "server-only";

import { createHash } from "node:crypto";

import { AUDIO_MIME_BY_EXT, type ElabAudioExt, elabAudioKey, elabHtmlKey, isTmpUploadKey } from "@/lib/r2/keys";
import { copyObject, deleteObject, getObjectBytes, getObjectStream, headObject, putObject, readHeadBytes, readRange } from "@/lib/r2/objects";
import { MAX_HTML_BYTES } from "@/lib/validation/upload.schema";

import { audioDurationSec, matchesAudioMagic } from "./audio";
import { decodeUtf8, describeHtmlProblems, inspectElaborationHtml, looksLikeHtml, withAudioPlaceholder } from "./html";

/** A problem with an uploaded elaboration file; the message is safe to show the admin. */
export class ElabFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ElabFileError";
  }
}

export type ElabUploadRef = { tmpKey: string; size: number; sha256: string };

const sha256Of = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

async function checkedHead(ref: ElabUploadRef, ext: RegExp, label: string) {
  if (!isTmpUploadKey(ref.tmpKey) || !ext.test(ref.tmpKey)) throw new ElabFileError(`${label}: upload key is invalid`);
  const head = await headObject("private", ref.tmpKey);
  if (!head) throw new ElabFileError(`${label}: the uploaded file was not found (it may have expired) — upload it again`);
  if (head.size !== ref.size) {
    await deleteObject("private", ref.tmpKey);
    throw new ElabFileError(`${label}: the uploaded file size does not match — upload it again`);
  }
  return head;
}

/**
 * HTML page (docs/15 P1.3): ≤ 2 MB, UTF-8, an HTML document, sha256 as the browser computed, no
 * external scripts / frames / foreign forms / absolute fetch; for videos the `<audio>` src becomes
 * {{AUDIO_URL}}. The processed page is stored at elab/{id}/{sha8}/{index|mobile}.html.
 */
export async function finaliseElabHtml(
  ref: ElabUploadRef,
  opts: { resourceId: string; which: "index" | "mobile"; needsAudio: boolean },
): Promise<{ key: string; size: number; sha256: string }> {
  const label = opts.which === "mobile" ? "Mobile HTML" : "HTML";
  await checkedHead(ref, /\.html$/, label);
  const fail = async (message: string): Promise<never> => {
    await deleteObject("private", ref.tmpKey);
    throw new ElabFileError(`${label}: ${message}`);
  };
  if (ref.size > MAX_HTML_BYTES) return fail("must be 2 MB or smaller");

  const bytes = await getObjectBytes("private", ref.tmpKey);
  if (sha256Of(bytes) !== ref.sha256.toLowerCase()) return fail("the file does not match its checksum — upload it again");
  const text = decodeUtf8(bytes);
  if (text == null) return fail("must be saved as UTF-8");
  if (!looksLikeHtml(text)) return fail("is not an HTML document (it should start with <!DOCTYPE html> or <html>)");
  const problems = inspectElaborationHtml(text);
  if (problems.length) return fail(describeHtmlProblems(problems));

  let html = text;
  if (opts.needsAudio) {
    const out = withAudioPlaceholder(text);
    if (out.replaced === 0) return fail('has no <audio src="…"> element for the narration');
    html = out.html;
  }
  const body = Buffer.from(html, "utf-8");
  const sha256 = sha256Of(body);
  const key = elabHtmlKey(opts.resourceId, sha256, opts.which);
  await putObject("private", key, body, { contentType: "text/html; charset=utf-8", cacheControl: "private, no-store" });
  await deleteObject("private", ref.tmpKey);
  return { key, size: body.length, sha256 };
}

/**
 * Narration audio: signature, server-side sha256, duration (MP4 mvhd / MP3 frames / ADTS / Ogg
 * granule — plain JS), then moved to elab/{id}/{sha8}/audio.<ext>.
 */
export async function finaliseElabAudio(
  ref: ElabUploadRef,
  opts: { resourceId: string },
): Promise<{ key: string; size: number; mime: (typeof AUDIO_MIME_BY_EXT)[ElabAudioExt]; durationSec: number | null }> {
  const head = await checkedHead(ref, /\.(m4a|mp3|aac|ogg)$/, "Audio");
  const ext = ref.tmpKey.slice(ref.tmpKey.lastIndexOf(".") + 1) as ElabAudioExt;
  const fail = async (message: string): Promise<never> => {
    await deleteObject("private", ref.tmpKey);
    throw new ElabFileError(`Audio: ${message}`);
  };
  if (!matchesAudioMagic(await readHeadBytes("private", ref.tmpKey, 16), ext)) return fail(`that file is not a .${ext} audio file`);

  const hash = createHash("sha256");
  for await (const chunk of await getObjectStream("private", ref.tmpKey)) {
    hash.update(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  }
  if (hash.digest("hex") !== ref.sha256.toLowerCase()) return fail("the file does not match its checksum — upload it again");

  const durationSec = await audioDurationSec(ext, head.size, (start, end) => readRange("private", ref.tmpKey, start, end));
  const key = elabAudioKey(opts.resourceId, ref.sha256.toLowerCase(), ext);
  const mime = AUDIO_MIME_BY_EXT[ext];
  await copyObject({ bucket: "private", key: ref.tmpKey }, { bucket: "private", key }, { contentType: mime, cacheControl: "private, no-store" });
  await deleteObject("private", ref.tmpKey);
  return { key, size: head.size, mime, durationSec };
}
