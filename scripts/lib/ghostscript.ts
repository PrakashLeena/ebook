/**
 * Ghostscript + qpdf for local / CI PDF scripts (docs/19 T5). Never imported by the app (src/).
 *
 * Resolution order: GS / QPDF env vars → PATH (gs, gswin64c, qpdf) → the default Windows install
 * folders (C:\Program Files\gs\gs*\bin, C:\Program Files\qpdf*\bin). On Ubuntu (GitHub Actions)
 * `apt-get install ghostscript qpdf` puts both on PATH. Never run on Vercel.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

function onPath(name: string): string | null {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8" });
  const first = r.status === 0 ? r.stdout.split(/\r?\n/).find(Boolean) : undefined;
  return first?.trim() || null;
}

function inProgramFiles(dirPrefix: string, exe: string): string | null {
  if (process.platform !== "win32") return null;
  const root = process.env.ProgramFiles ?? "C:\\Program Files";
  if (!existsSync(root)) return null;
  const dirs = readdirSync(root)
    .filter((d) => d.toLowerCase().startsWith(dirPrefix))
    .sort()
    .reverse();
  for (const d of dirs) {
    // gs: Program Files\gs\gs10.08.0\bin ; qpdf: Program Files\qpdf\bin
    const nested = path.join(root, d);
    const candidates = [path.join(nested, "bin", exe), ...(existsSync(nested) ? readdirSync(nested).map((v) => path.join(nested, v, "bin", exe)) : [])];
    const hit = candidates.find((c) => existsSync(c));
    if (hit) return hit;
  }
  return null;
}

const MISSING = (what: string, env: string) =>
  `${what} is not installed on this machine.\n  Windows: see docs/19 T5 (Ghostscript from Artifex, qpdf via winget QPDF.QPDF).\n  Ubuntu: apt-get install ghostscript qpdf.\n  Or set ${env}=/path/to/binary.`;

let gsBin: string | undefined;
let qpdfBin: string | undefined;

export function ghostscript(): string {
  gsBin ??= process.env.GS ?? onPath("gs") ?? onPath("gswin64c") ?? inProgramFiles("gs", "gswin64c.exe") ?? undefined;
  if (!gsBin) throw new Error(MISSING("Ghostscript", "GS"));
  return gsBin;
}

export function qpdf(): string {
  qpdfBin ??= process.env.QPDF ?? onPath("qpdf") ?? inProgramFiles("qpdf", "qpdf.exe") ?? undefined;
  if (!qpdfBin) throw new Error(MISSING("qpdf", "QPDF"));
  return qpdfBin;
}

/** Runs a binary; throws with its stderr on a non-zero exit. qpdf exit 3 = warnings (output is fine). */
export function run(bin: string, args: string[], okCodes: number[] = [0]): string {
  const r = spawnSync(bin, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  if (r.error) throw r.error;
  if (!okCodes.includes(r.status ?? -1)) throw new Error(`${path.basename(bin)} exited ${r.status}: ${(r.stderr || r.stdout).slice(0, 600)}`);
  return r.stdout;
}

/** Page count (qpdf). */
export const pageCount = (file: string) => Number(run(qpdf(), ["--show-npages", file], [0, 3]).trim());

/** Linearize ("fast web view": page 1 can show before the whole file arrives). */
export function linearize(input: string, output: string) {
  run(qpdf(), ["--linearize", "--object-streams=generate", input, output], [0, 3]);
}

/**
 * True when every page is (near) colourless. Uses Ghostscript's inkcov device at a low resolution:
 * per page "C M Y K CMYK OK"; a page counts as colour when any of C/M/Y differs from the others.
 */
export function isGrayscale(file: string): boolean {
  const out = run(ghostscript(), ["-q", "-dSAFER", "-dNOPAUSE", "-dBATCH", "-r24", "-sDEVICE=inkcov", "-o", "-", file]);
  const pages = out
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).slice(0, 3).map(Number))
    .filter((v) => v.length === 3 && v.every((n) => Number.isFinite(n)));
  if (pages.length === 0) return false;
  // Gray content renders as equal C=M=Y (or zero) in inkcov; colour makes them diverge.
  return pages.every(([c, m, y]) => Math.max(c!, m!, y!) - Math.min(c!, m!, y!) < 0.01);
}

export type CompressOpts = { dpi: number; gray: boolean; jpegQFactor?: number };

/**
 * Recompress images (downsample to `dpi`, JPEG), keep vector text and fonts. Mono (1-bit) scans
 * stay lossless (CCITT) at 300 dpi so thin text lines survive.
 */
export function compressPdf(input: string, output: string, o: CompressOpts) {
  const q = o.jpegQFactor ?? 0.5; // ≈ JPEG quality 70
  const dict = `<< /QFactor ${q} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>`;
  run(ghostscript(), [
    "-q",
    "-dSAFER",
    "-dNOPAUSE",
    "-dBATCH",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.6",
    // Never re-orient pages: the default (/PageByPage) guesses from text direction and turns scans sideways.
    "-dAutoRotatePages=/None",
    "-dDetectDuplicateImages=true",
    "-dCompressFonts=true",
    "-dEmbedAllFonts=true",
    "-dSubsetFonts=true",
    "-dDownsampleColorImages=true",
    "-dDownsampleGrayImages=true",
    "-dDownsampleMonoImages=true",
    "-dColorImageDownsampleType=/Bicubic",
    "-dGrayImageDownsampleType=/Bicubic",
    "-dMonoImageDownsampleType=/Subsample",
    `-dColorImageResolution=${o.dpi}`,
    `-dGrayImageResolution=${o.dpi}`,
    "-dMonoImageResolution=300",
    "-dColorImageDownsampleThreshold=1.0",
    "-dGrayImageDownsampleThreshold=1.0",
    "-dMonoImageDownsampleThreshold=1.0",
    "-dAutoFilterColorImages=false",
    "-dAutoFilterGrayImages=false",
    "-dColorImageFilter=/DCTEncode",
    "-dGrayImageFilter=/DCTEncode",
    "-dMonoImageFilter=/CCITTFaxEncode",
    "-dPassThroughJPEGImages=false",
    ...(o.gray ? ["-sColorConversionStrategy=Gray", "-dProcessColorModel=/DeviceGray"] : []),
    "-o",
    output,
    "-c",
    `<< /ColorImageDict ${dict} /GrayImageDict ${dict} >> setdistillerparams`,
    "-f",
    input,
  ]);
}

/** Render one page to PNG at `dpi` (for QA images and previews). */
export function renderPage(input: string, page: number, dpi: number, output: string, gray = false) {
  run(ghostscript(), [
    "-q",
    "-dSAFER",
    "-dNOPAUSE",
    "-dBATCH",
    `-sDEVICE=${gray ? "pnggray" : "png16m"}`,
    "-dTextAlphaBits=4",
    "-dGraphicsAlphaBits=4",
    `-r${dpi}`,
    `-dFirstPage=${page}`,
    `-dLastPage=${page}`,
    "-o",
    output,
    input,
  ]);
}
