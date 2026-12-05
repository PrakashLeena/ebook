/**
 * Preloader video assets (docs/12 §1.1) from assets-src/preloader/preloader-source.mp4 (not deployed):
 *   public/preloader/preloader.webm        VP9, no audio, 704×396, 24 fps, ≤ 350 KB
 *   public/preloader/preloader.mp4         H.264 main, no audio, +faststart, ≤ 500 KB (Safari/iOS)
 *   public/preloader/preloader-poster.webp last frame (full logo), ≤ 25 KB (also the reduced-motion image)
 *
 *   FFMPEG=/path/to/ffmpeg npm run preloader:optimize              # default: --mode=speed
 *   npm run preloader:optimize -- --mode=cut --out=/tmp/preloader   # compare the 3 s cut
 *
 * The "SL BOOK" lettering only appears in the source's last ~0.8 s, so the default speeds the whole
 * clip (after its blank first LEAD_TRIM_S) up to SPEED_TARGET_S instead of cutting it.
 * Needs an ffmpeg build with libvpx-vp9, libx264 and libwebp (FFMPEG env var, else `ffmpeg` on PATH).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const SRC = path.join("assets-src", "preloader", "preloader-source.mp4");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const MODE = (args.get("mode") ?? "speed") as "speed" | "cut";
const OUT = args.get("out") ?? path.join("public", "preloader");

const SIZE = "704:396"; // 16:9, even dimensions, ≤ 720×405
const FPS = 24;
const CUT_S = 3;
/** Speed mode: drop the blank paper at the start, then fit the rest into SPEED_TARGET_S so the
 *  final logo frame plays before the 2.95 s cap even when the video starts ~0.5 s late. */
const LEAD_TRIM_S = 0.4;
const SPEED_TARGET_S = 2.4;
const LIMIT = { webm: 350 * 1024, mp4: 500 * 1024, poster: 25 * 1024 };

function ffmpeg(argv: string[]): string {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-y", ...argv], { encoding: "utf8" });
  if (r.error) throw new Error(`Cannot run ffmpeg (${FFMPEG}): ${r.error.message}. Set FFMPEG=/path/to/ffmpeg.`);
  if (r.status !== 0) throw new Error(`ffmpeg failed:\n${r.stderr.slice(-2000)}`);
  return r.stderr;
}

function duration(file: string): number {
  const probe = spawnSync(FFMPEG, ["-hide_banner", "-i", file], { encoding: "utf8" }).stderr;
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe);
  if (!m) throw new Error(`No duration for ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

const kb = (file: string) => statSync(file).size / 1024;

/** Re-encode at rising CRF / falling quality until the file fits its budget. */
function fit(file: string, limit: number, steps: number[], encode: (q: number) => void): number {
  for (const q of steps) {
    encode(q);
    if (statSync(file).size <= limit) return q;
  }
  throw new Error(`${file} is still ${kb(file).toFixed(0)} KB > ${(limit / 1024).toFixed(0)} KB at the last step`);
}

mkdirSync(OUT, { recursive: true });
const srcDuration = duration(SRC);
const speed = (srcDuration - LEAD_TRIM_S) / SPEED_TARGET_S;
// Input options (before -i): the cut keeps the first CUT_S s; speed mode skips the blank lead-in.
const input = MODE === "cut" ? ["-t", String(CUT_S), "-i", SRC] : ["-ss", String(LEAD_TRIM_S), "-i", SRC];
const vf = `${MODE === "speed" ? `setpts=PTS/${speed.toFixed(4)},` : ""}scale=${SIZE}:flags=lanczos,fps=${FPS},format=yuv420p`;

const webm = path.join(OUT, "preloader.webm");
// VP9 from crf 44: visually equal to H.264 crf 26 on this line art at ~half the bytes of crf 34.
const crfWebm = fit(webm, LIMIT.webm, [44, 48, 52], (crf) =>
  ffmpeg([...input, "-an", "-vf", vf, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(crf), "-row-mt", "1", "-deadline", "good", "-cpu-used", "1", webm]),
);

const mp4 = path.join(OUT, "preloader.mp4");
const crfMp4 = fit(mp4, LIMIT.mp4, [26, 28, 30, 32, 34], (crf) =>
  ffmpeg([...input, "-an", "-vf", vf, "-c:v", "libx264", "-profile:v", "main", "-preset", "veryslow", "-crf", String(crf), "-movflags", "+faststart", mp4]),
);

// Poster: the final frame of the full clip — the complete logo (same frame in both modes'
// intent: it is what the reduced-motion visitor and the end of the video show).
const poster = path.join(OUT, "preloader-poster.webp");
const qPoster = fit(poster, LIMIT.poster, [80, 70, 60, 50, 40], (q) =>
  ffmpeg(["-sseof", "-0.1", "-i", SRC, "-frames:v", "1", "-vf", `scale=${SIZE}:flags=lanczos`, "-c:v", "libwebp", "-quality", String(q), poster]),
);

console.log(`source ${SRC}: ${srcDuration.toFixed(2)} s, ${(kb(SRC) / 1024).toFixed(2)} MB`);
console.log(`mode ${MODE}${MODE === "speed" ? ` (skip ${LEAD_TRIM_S} s, ×${speed.toFixed(2)})` : ` (first ${CUT_S} s)`} → ${OUT}`);
console.log(`  preloader.webm        ${kb(webm).toFixed(0)} KB  ${duration(webm).toFixed(2)} s  (VP9 crf ${crfWebm})`);
console.log(`  preloader.mp4         ${kb(mp4).toFixed(0)} KB  ${duration(mp4).toFixed(2)} s  (H.264 crf ${crfMp4})`);
console.log(`  preloader-poster.webp ${kb(poster).toFixed(1)} KB  (quality ${qPoster})`);
