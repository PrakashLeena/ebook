/**
 * ffmpeg / ffprobe for local media scripts (preloader:optimize; optional local audio re-encode).
 *
 * Binaries come from `ffmpeg-static` / `ffprobe-static` in the separate package tools/media/
 * (docs/14 R0.2), installed only on machines that run media scripts (`npm run media:install`).
 * The root `npm ci` (Vercel, CI) never downloads these ~400 MB of binaries. (`npm ci --omit=optional`
 * is not used for this: it would also drop Next's SWC, sharp, Tailwind oxide and lightningcss
 * platform binaries, which are optionalDependencies too.) Nothing in the app (src/) may import this.
 * FFMPEG / FFPROBE env vars override them (e.g. a system build with extra encoders).
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

/** Resolves packages from tools/media/node_modules, not the app's. */
const require = createRequire(new URL("../../tools/media/package.json", import.meta.url));

const MISSING =
  "ffmpeg/ffprobe are not installed on this machine (they are kept out of the app's dependencies).\n" +
  "  Run `npm run media:install` once, or set FFMPEG=/path/to/ffmpeg and FFPROBE=/path/to/ffprobe.";

/** Loads a media-tools package; null when tools/media is not installed. */
function optional<T>(name: string): T | null {
  try {
    return require(name) as T;
  } catch {
    return null;
  }
}

function resolveFfmpeg(): string {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const bin = optional<string | null>("ffmpeg-static");
  if (!bin) {
    console.error(`\n✖ ${MISSING}\n`);
    process.exit(1);
  }
  return bin;
}

function resolveFfprobe(): string {
  if (process.env.FFPROBE) return process.env.FFPROBE;
  const mod = optional<{ path: string }>("ffprobe-static");
  if (!mod?.path) {
    console.error(`\n✖ ${MISSING}\n`);
    process.exit(1);
  }
  return mod.path;
}

export const FFMPEG: string = resolveFfmpeg();
export const FFPROBE: string = resolveFfprobe();

/** Runs ffmpeg (always -hide_banner -y); returns stderr (ffmpeg's log). Throws on failure. */
export function ffmpeg(argv: string[]): string {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-y", ...argv], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`Cannot run ffmpeg (${FFMPEG}): ${r.error.message}. Set FFMPEG=/path/to/ffmpeg.`);
  if (r.status !== 0) throw new Error(`ffmpeg failed:\n${r.stderr.slice(-2000)}`);
  return r.stderr;
}

/** Runs ffmpeg and returns its stdout as bytes (e.g. `-f rawvideo pipe:1`). */
export function ffmpegBuffer(argv: string[]): Buffer {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", ...argv], { maxBuffer: 256 * 1024 * 1024 });
  if (r.error) throw new Error(`Cannot run ffmpeg (${FFMPEG}): ${r.error.message}`);
  if (r.status !== 0) throw new Error(`ffmpeg failed:\n${r.stderr.toString("utf8").slice(-2000)}`);
  return r.stdout;
}

/** Container duration in seconds (ffprobe). */
export function probeDuration(file: string): number {
  const r = spawnSync(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" });
  if (r.error) throw new Error(`Cannot run ffprobe (${FFPROBE}): ${r.error.message}. Set FFPROBE=/path/to/ffprobe.`);
  const s = Number(r.stdout.trim());
  if (r.status !== 0 || !Number.isFinite(s)) throw new Error(`No duration for ${file}: ${r.stderr}`);
  return s;
}
