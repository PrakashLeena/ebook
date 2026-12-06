/**
 * Narration audio checks for HTML elaboration videos (docs/15 P1.3): file signature and duration,
 * read in plain JS from a few byte ranges — no ffmpeg on the server. Pure (unit-tested).
 *
 *  - M4A / MP4 : walk the top-level atoms to `moov`, read `mvhd` (timescale + duration).
 *  - MP3       : skip ID3v2, read the first frame header; Xing/Info/VBRI frame count, else CBR estimate.
 *  - AAC (ADTS): average frame length over the first frames → frame count × 1024 samples.
 *  - OGG       : sample rate from the Vorbis/Opus id header, last page granule position from the tail.
 */
import type { ElabAudioExt } from "@/lib/r2/keys";

/** Bytes [start, end) of the file. */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;

const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end));
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u32le = (b: Uint8Array, o: number) => b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + ((b[o + 3] << 24) >>> 0);
const u64 = (b: Uint8Array, o: number) => u32(b, o) * 2 ** 32 + u32(b, o + 4);
const u64le = (b: Uint8Array, o: number) => u32le(b, o) + u32le(b, o + 4) * 2 ** 32;

/** Size of an ID3v2 tag at the start of the file (0 if none). */
export function id3v2Size(b: Uint8Array): number {
  if (b.length < 10 || ascii(b, 0, 3) !== "ID3") return 0;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  return 10 + size + (b[5] & 0x10 ? 10 : 0);
}

const isAdts = (b: Uint8Array, o = 0) => b.length >= o + 7 && b[o] === 0xff && (b[o + 1] & 0xf6) === 0xf0;
const isMpegFrame = (b: Uint8Array, o = 0) => b.length >= o + 4 && b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0 && (b[o + 1] & 0x06) !== 0;

/** File signature of each accepted narration format (first ~16 bytes; MP3/AAC may start with ID3). */
export function matchesAudioMagic(b: Uint8Array, ext: ElabAudioExt): boolean {
  switch (ext) {
    case "m4a":
      return b.length >= 12 && ascii(b, 4, 8) === "ftyp";
    case "ogg":
      return b.length >= 4 && ascii(b, 0, 4) === "OggS";
    case "mp3":
      return (b.length >= 3 && ascii(b, 0, 3) === "ID3") || isMpegFrame(b);
    case "aac":
      return (b.length >= 3 && ascii(b, 0, 3) === "ID3") || isAdts(b);
  }
}

const MAX_SEC = 24 * 3600;
const sane = (sec: number) => (Number.isFinite(sec) && sec > 0 && sec <= MAX_SEC ? Math.round(sec) : null);

// ── MP4 / M4A ──────────────────────────────────────────────────────────────────────────────

/** mvhd duration of an MP4/M4A: top-level atoms are walked with small ranged reads. */
export async function mp4Duration(size: number, read: ReadRange): Promise<number | null> {
  let offset = 0;
  for (let i = 0; i < 64 && offset + 8 <= size; i++) {
    const h = await read(offset, Math.min(size, offset + 16));
    let atomSize = u32(h, 0);
    const type = ascii(h, 4, 8);
    let header = 8;
    if (atomSize === 1) {
      atomSize = u64(h, 8);
      header = 16;
    } else if (atomSize === 0) atomSize = size - offset;
    if (atomSize < header) return null;
    if (type === "moov") {
      const body = await read(offset + header, Math.min(size, offset + atomSize, offset + header + 32 * 1024 * 1024));
      return mvhdDuration(body);
    }
    offset += atomSize;
  }
  return null;
}

/** Find `mvhd` among the children of a moov body. */
export function mvhdDuration(moov: Uint8Array): number | null {
  let o = 0;
  while (o + 8 <= moov.length) {
    const size = u32(moov, o);
    if (ascii(moov, o + 4, o + 8) === "mvhd") {
      const v = moov[o + 8];
      const timescale = v === 1 ? u32(moov, o + 28) : u32(moov, o + 20);
      const duration = v === 1 ? u64(moov, o + 32) : u32(moov, o + 24);
      return timescale > 0 ? sane(duration / timescale) : null;
    }
    if (size < 8) return null;
    o += size;
  }
  return null;
}

// ── MP3 ────────────────────────────────────────────────────────────────────────────────────

const MP3_BITRATES = {
  v1l3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2l3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const MP3_RATES = [
  [11025, 12000, 8000], // MPEG 2.5
  [0, 0, 0],
  [22050, 24000, 16000], // MPEG 2
  [44100, 48000, 32000], // MPEG 1
];

export function mp3Duration(head: Uint8Array, start: number, size: number, hasId3v1: boolean): number | null {
  // Find the first frame sync after the ID3 tag (some encoders pad).
  let o = 0;
  while (o + 4 <= head.length && !isMpegFrame(head, o)) o++;
  if (o + 4 > head.length) return null;
  const b1 = head[o + 1];
  const b2 = head[o + 2];
  const b3 = head[o + 3];
  const version = (b1 >> 3) & 0x03; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  const layer = (b1 >> 1) & 0x03; // 1 = Layer III
  const rate = MP3_RATES[version]?.[(b2 >> 2) & 0x03] ?? 0;
  if (!rate || version === 1) return null;
  const mpeg1 = version === 3;
  const spf = layer === 1 ? (mpeg1 ? 1152 : 576) : layer === 2 ? 1152 : 384;
  const mono = (b3 >> 6) === 3;
  const side = mpeg1 ? (mono ? 17 : 32) : mono ? 9 : 17;
  const xing = o + 4 + side;
  const tag = head.length >= xing + 12 ? ascii(head, xing, xing + 4) : "";
  if ((tag === "Xing" || tag === "Info") && head[xing + 7] & 0x01) return sane((u32(head, xing + 8) * spf) / rate);
  const vbri = o + 36;
  if (head.length >= vbri + 18 && ascii(head, vbri, vbri + 4) === "VBRI") return sane((u32(head, vbri + 14) * spf) / rate);
  const kbps = (mpeg1 ? MP3_BITRATES.v1l3 : MP3_BITRATES.v2l3)[(b2 >> 4) & 0x0f] ?? 0;
  if (!kbps) return null;
  const audioBytes = size - start - o - (hasId3v1 ? 128 : 0);
  return sane((audioBytes * 8) / (kbps * 1000));
}

// ── AAC (ADTS) ─────────────────────────────────────────────────────────────────────────────

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

export function adtsDuration(head: Uint8Array, start: number, size: number): number | null {
  let o = 0;
  let frames = 0;
  let bytes = 0;
  let rate = 0;
  while (isAdts(head, o) && frames < 2000) {
    rate ||= AAC_RATES[(head[o + 2] >> 2) & 0x0f] ?? 0;
    const len = ((head[o + 3] & 0x03) << 11) | (head[o + 4] << 3) | (head[o + 5] >> 5);
    if (len < 7 || o + len > head.length) break;
    frames++;
    bytes += len;
    o += len;
  }
  if (!frames || !rate) return null;
  return sane((((size - start) / (bytes / frames)) * 1024) / rate);
}

// ── OGG (Vorbis / Opus) ────────────────────────────────────────────────────────────────────

export function oggDuration(head: Uint8Array, tail: Uint8Array): number | null {
  if (head.length < 64 || ascii(head, 0, 4) !== "OggS") return null;
  const segments = head[26];
  const packet = 27 + segments;
  let rate = 0;
  let preSkip = 0;
  if (ascii(head, packet + 1, packet + 7) === "vorbis") rate = u32le(head, packet + 12);
  else if (ascii(head, packet, packet + 8) === "OpusHead") {
    rate = 48000;
    preSkip = head[packet + 10] + (head[packet + 11] << 8);
  }
  if (!rate) return null;
  for (let o = tail.length - 14; o >= 0; o--) {
    if (tail[o] === 0x4f && ascii(tail, o, o + 4) === "OggS") return sane((u64le(tail, o + 6) - preSkip) / rate);
  }
  return null;
}

// ── Entry point ────────────────────────────────────────────────────────────────────────────

const HEAD = 128 * 1024;

/** Duration in whole seconds, or null when it cannot be read (the admin form's hint is used then). */
export async function audioDurationSec(ext: ElabAudioExt, size: number, read: ReadRange): Promise<number | null> {
  try {
    if (ext === "m4a") return await mp4Duration(size, read);
    if (ext === "ogg") {
      const head = await read(0, Math.min(size, 4096));
      const tail = await read(Math.max(0, size - 64 * 1024), size);
      return oggDuration(head, tail);
    }
    let head = await read(0, Math.min(size, HEAD));
    const start = id3v2Size(head);
    if (start > 0) head = await read(start, Math.min(size, start + HEAD));
    if (ext === "aac") return adtsDuration(head, start, size);
    const tag = size > 128 ? await read(size - 128, size - 125) : new Uint8Array();
    return mp3Duration(head, start, size, tag.length === 3 && ascii(tag, 0, 3) === "TAG");
  } catch {
    return null;
  }
}
