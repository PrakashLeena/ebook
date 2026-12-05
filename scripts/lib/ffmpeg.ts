/**
 * ffmpeg / ffprobe for build scripts (preloader:optimize, later content:import).
 *
 * Binaries come from the `ffmpeg-static` / `ffprobe-static` devDependencies, so the scripts run
 * on any machine and in CI with no system install. FFMPEG / FFPROBE env vars override them
 * (e.g. a system build with extra encoders).
 */
import { spawnSync } from "node:child_process";

import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";

export const FFMPEG: string = process.env.FFMPEG || ffmpegStatic || "";
export const FFPROBE: string = process.env.FFPROBE || ffprobeStatic.path;

if (!FFMPEG) throw new Error("No ffmpeg binary for this platform: install ffmpeg-static or set FFMPEG=/path/to/ffmpeg.");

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
