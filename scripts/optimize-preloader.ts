/**
 * Preloader video assets (docs/12 §1.1, docs/13 A2) from assets-src/preloader/preloader-source.mp4 (not deployed):
 *   public/preloader/preloader.webm        VP9, no audio, 704×396, 24 fps, ≤ 350 KB
 *   public/preloader/preloader.mp4         H.264 main, no audio, +faststart, ≤ 500 KB (Safari/iOS)
 *   public/preloader/preloader-poster.webp last frame (full logo), ≤ 25 KB (also the reduced-motion image)
 *   src/config/preloader.ts                the video's background colour (sampled from its corners) and
 *                                          the paper "lift" that keys the paper to that colour (below)
 *
 *   npm run preloader:optimize                                      # default: --mode=speed
 *   npm run preloader:optimize -- --mode=cut --out=/tmp/preloader   # compare the 3 s cut
 *
 * The "SL BOOK" lettering only appears in the source's last ~0.8 s, so the default speeds the whole
 * clip (after its blank first LEAD_TRIM_S) up ×SPEED instead of cutting it.
 * ffmpeg / ffprobe come from the ffmpeg-static / ffprobe-static optionalDependencies (scripts/lib/ffmpeg.ts);
 * FFMPEG / FFPROBE env vars override them.
 */
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { FFMPEG, ffmpeg, ffmpegBuffer, probeDuration } from "./lib/ffmpeg";

const SRC = path.join("assets-src", "preloader", "preloader-source.mp4");
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const MODE = (args.get("mode") ?? "speed") as "speed" | "cut";
const OUT = args.get("out") ?? path.join("public", "preloader");
/** The generated config is only written for the real output, not for --out experiments. */
const CONFIG = args.has("out") ? null : path.join("src", "config", "preloader.ts");

const W = 704;
const H = 396;
const SIZE = `${W}:${H}`; // 16:9, even dimensions, ≤ 720×405
const FPS = 24;
const CUT_S = 3;
/** Speed mode: drop the blank paper at the start, then play the rest ×SPEED (docs/13 A2: ×3, ≈ 3.2 s,
 *  inside the 3.8 s cap). */
const LEAD_TRIM_S = 0.4;
const SPEED = 3;
const LIMIT = { webm: 350 * 1024, mp4: 500 * 1024, poster: 25 * 1024 };

const kb = (file: string) => statSync(file).size / 1024;

/** Re-encode at rising CRF / falling quality until the file fits its budget. */
function fit(file: string, limit: number, steps: number[], encode: (q: number) => void): number {
  for (const q of steps) {
    encode(q);
    if (statSync(file).size <= limit) return q;
  }
  throw new Error(`${file} is still ${kb(file).toFixed(0)} KB > ${(limit / 1024).toFixed(0)} KB at the last step`);
}

/**
 * Paper lift (docs/13 A2 fallback): the paper is mottled (corner pixels vary by ~9 levels), so a
 * flat overlay of the median colour still shows the frame's edges. The canvas is shown with
 * `filter: brightness(LIFT)`, which takes every paper pixel to white, and `mix-blend-mode: multiply`
 * over the overlay colour, which turns white into exactly that colour; the navy / gold lines barely
 * change (×LIFT, then ×~0.92). LIFT = 255 / (the 0.5th-percentile darkest channel in the outer
 * RING px of four frames − 2 levels of margin). All on the GPU: no per-frame pixel work in JS.
 */
function paperLift(file: string, seconds: number): number {
  const RING = 24;
  const vals: number[] = [];
  for (const at of [0.05, 0.3, 0.6, 0.95]) {
    const frame = ffmpegBuffer(["-ss", (seconds * at).toFixed(3), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x >= RING && x < W - RING && y >= RING && y < H - RING) continue;
        const i = (y * W + x) * 3;
        vals.push(Math.min(frame[i], frame[i + 1], frame[i + 2]));
      }
    }
  }
  vals.sort((p, q) => p - q);
  const paperMin = vals[Math.floor(vals.length * 0.005)] - 2;
  if (paperMin < 180) throw new Error(`Frame border is not paper-like (0.5th percentile ${paperMin + 2}): check the source`);
  return Math.ceil((255 / paperMin) * 1000) / 1000;
}

/**
 * The background colour as a decoder renders it: frames at 10/50/95 % of the clip, an 8×8 patch
 * 4px in from each corner, per-channel median over all those pixels.
 */
function sampleBackground(file: string, seconds: number): { hex: string; spread: number } {
  const PATCH = 8;
  const INSET = 4;
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  for (const at of [0.1, 0.5, 0.95]) {
    const frame = ffmpegBuffer(["-ss", (seconds * at).toFixed(3), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
    if (frame.length !== W * H * 3) throw new Error(`Unexpected frame size ${frame.length} from ${file}`);
    for (const [x0, y0] of [
      [INSET, INSET],
      [W - INSET - PATCH, INSET],
      [INSET, H - INSET - PATCH],
      [W - INSET - PATCH, H - INSET - PATCH],
    ]) {
      for (let y = y0; y < y0 + PATCH; y++) {
        for (let x = x0; x < x0 + PATCH; x++) {
          const i = (y * W + x) * 3;
          r.push(frame[i]);
          g.push(frame[i + 1]);
          b.push(frame[i + 2]);
        }
      }
    }
  }
  const median = (xs: number[]) => [...xs].sort((p, q) => p - q)[xs.length >> 1];
  const spread = Math.max(...[r, g, b].map((xs) => Math.max(...xs) - Math.min(...xs)));
  const hex = `#${[r, g, b].map((xs) => median(xs).toString(16).padStart(2, "0")).join("")}`;
  return { hex, spread };
}

mkdirSync(OUT, { recursive: true });
const srcDuration = probeDuration(SRC);
// Input options (before -i): the cut keeps the first CUT_S s; speed mode skips the blank lead-in.
const input = MODE === "cut" ? ["-t", String(CUT_S), "-i", SRC] : ["-ss", String(LEAD_TRIM_S), "-i", SRC];
const vf = `${MODE === "speed" ? `setpts=PTS/${SPEED},` : ""}scale=${SIZE}:flags=lanczos,fps=${FPS},format=yuv420p`;

const webm = path.join(OUT, "preloader.webm");
// VP9 from crf 44: visually equal to H.264 crf 26 on this line art at ~half the bytes of crf 34.
const crfWebm = fit(webm, LIMIT.webm, [44, 48, 52], (crf) =>
  ffmpeg([...input, "-an", "-vf", vf, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(crf), "-row-mt", "1", "-deadline", "good", "-cpu-used", "1", webm]),
);

const mp4 = path.join(OUT, "preloader.mp4");
const crfMp4 = fit(mp4, LIMIT.mp4, [26, 28, 30, 32, 34], (crf) =>
  ffmpeg([...input, "-an", "-vf", vf, "-c:v", "libx264", "-profile:v", "main", "-preset", "veryslow", "-crf", String(crf), "-movflags", "+faststart", mp4]),
);

const webmS = probeDuration(webm);
const mp4S = probeDuration(mp4);
// Chrome / Firefox / Android play the WebM (first <source>), so its colour is the overlay's.
const bg = sampleBackground(webm, webmS);
const bgMp4 = sampleBackground(mp4, mp4S);
const lift = paperLift(webm, webmS);

// Poster: the final frame of the full clip — the complete logo (what the reduced-motion visitor
// and the end of the video show). The paper lift is baked in (paper → white), and the CSS shows it
// with background-blend-mode: multiply over the overlay colour, like the canvas.
const poster = path.join(OUT, "preloader-poster.webp");
const lut = `lutrgb=r='clip(val*${lift},0,255)':g='clip(val*${lift},0,255)':b='clip(val*${lift},0,255)'`;
const qPoster = fit(poster, LIMIT.poster, [80, 70, 60, 50, 40], (q) =>
  ffmpeg(["-sseof", "-0.1", "-i", SRC, "-frames:v", "1", "-vf", `scale=${SIZE}:flags=lanczos,${lut}`, "-c:v", "libwebp", "-quality", String(q), poster]),
);

if (CONFIG) {
  writeFileSync(
    CONFIG,
    `// Generated by scripts/optimize-preloader.ts (npm run preloader:optimize) — do not edit by hand.

/** The preloader video's own background colour (median of its corner pixels, WebM as decoded).
 *  Used as the full-viewport overlay colour so the video frame has no visible edge (docs/13 A2). */
export const PRELOADER_BG = "${bg.hex}";
/** CSS brightness() for the canvas: takes the mottled paper to white; multiply then makes it PRELOADER_BG. */
export const PRELOADER_LIFT = ${lift};
/** Duration of public/preloader/preloader.webm in ms. */
export const PRELOADER_VIDEO_MS = ${Math.round(webmS * 1000)};
`,
  );
}

console.log(`ffmpeg ${FFMPEG}`);
console.log(`source ${SRC}: ${srcDuration.toFixed(2)} s, ${(kb(SRC) / 1024).toFixed(2)} MB`);
console.log(`mode ${MODE}${MODE === "speed" ? ` (skip ${LEAD_TRIM_S} s, ×${SPEED})` : ` (first ${CUT_S} s)`} → ${OUT}`);
console.log(`  preloader.webm        ${kb(webm).toFixed(0)} KB  ${webmS.toFixed(2)} s  (VP9 crf ${crfWebm})`);
console.log(`  preloader.mp4         ${kb(mp4).toFixed(0)} KB  ${mp4S.toFixed(2)} s  (H.264 crf ${crfMp4})`);
console.log(`  preloader-poster.webp ${kb(poster).toFixed(1)} KB  (quality ${qPoster})`);
console.log(`  paper lift            ×${lift}`);
console.log(`  background            webm ${bg.hex} (corner spread ${bg.spread})  mp4 ${bgMp4.hex} (spread ${bgMp4.spread})${CONFIG ? ` → ${CONFIG}` : ""}`);
