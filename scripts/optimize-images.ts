/**
 * Generate optimized level, brand, background and Open Graph assets.
 *
 *   npm run images:optimize
 *   npm run images:optimize -- --levels-src ../level-image-originals
 *   npm run images:optimize -- --brand-src <directory> --levels-src <directory>
 *   npm run images:optimize -- --logo-src assets-src/brand/sl-book-logo.jpg   (the default)
 *
 * Brand inputs default to the project root. Originals can be moved outside the repository
 * after generation; pass their retained directory with --brand-src to regenerate them.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

type LevelJob = { name: "al" | "ol" | "grade"; file: string };
type OutputFormat = "avif" | "webp";

const LEVEL_JOBS: LevelJob[] = [
  { name: "al", file: "AL.jpg" },
  { name: "ol", file: "OL.jpg" },
  { name: "grade", file: "Gemini_Generated_Image_whcu7kwhcu7kwhcu.jpg" },
];
const WIDTHS = [800, 400] as const;
const ASPECT = 16 / 9;
const LEVEL_OUT = path.join(process.cwd(), "public", "images", "levels");
const IMAGE_OUT = path.join(process.cwd(), "public", "images", "bg");
const BRAND_OUT = path.join(process.cwd(), "public", "brand");
const ICON_OUT = path.join(process.cwd(), "public", "icons");
const APP_OUT = path.join(process.cwd(), "src", "app");
const MANIFEST = path.join(process.cwd(), "src", "config", "levelImages.generated.ts");
const MAX_BACKGROUND_BYTES = [70, 110, 150].map((kb) => kb * 1024);

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function ensureDirs() {
  await Promise.all(
    [LEVEL_OUT, IMAGE_OUT, BRAND_OUT, ICON_OUT, path.join(process.cwd(), "public", "og")].map((dir) =>
      mkdir(dir, { recursive: true }),
    ),
  );
}

async function processLevel(srcDir: string, job: LevelJob) {
  const input = path.join(srcDir, job.file);
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height) throw new Error(`Cannot read size of ${input}`);

  const cropW = Math.min(meta.width, Math.round(meta.height * ASPECT));
  const cropH = Math.round(cropW / ASPECT);
  const base = sharp(input).rotate().extract({ left: 0, top: 0, width: cropW, height: cropH });
  const widths = [...new Set(WIDTHS.map((w) => Math.min(w, cropW)))].sort((a, b) => b - a);
  const files: { width: number; height: number }[] = [];

  for (const width of widths) {
    const height = Math.round(width / ASPECT);
    const resized = base.clone().resize(width, height);
    const outputs = [
      { ext: "webp", buf: await resized.clone().webp({ quality: 68, effort: 6 }).toBuffer() },
      { ext: "avif", buf: await resized.clone().avif({ quality: 48, effort: 6 }).toBuffer() },
    ];
    for (const { ext, buf } of outputs) {
      const out = path.join(LEVEL_OUT, `${job.name}-${width}.${ext}`);
      await writeFile(out, buf);
      console.log(`${path.relative(process.cwd(), out)}  ${width}×${height}  ${(buf.length / 1024).toFixed(1)} KB`);
    }
    files.push({ width, height });
  }
  return { name: job.name, files };
}

async function encodeUnderBudget(
  input: string,
  width: number,
  format: OutputFormat,
  maxBytes: number,
): Promise<Buffer> {
  let quality = format === "avif" ? 48 : 68;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const pipeline = sharp(input).rotate().resize({ width, withoutEnlargement: true });
    const buffer =
      format === "avif"
        ? await pipeline.avif({ quality, effort: 6 }).toBuffer()
        : await pipeline.webp({ quality, effort: 6 }).toBuffer();
    if (buffer.length <= maxBytes) return buffer;
    quality -= 5;
  }
  throw new Error(`${path.basename(input)} ${width}w ${format} cannot meet ${Math.round(maxBytes / 1024)} KB budget`);
}

async function processBackground(input: string) {
  for (const [index, width] of [828, 1280, 1920].entries()) {
    const maxBytes = MAX_BACKGROUND_BYTES[index];
    for (const format of ["avif", "webp"] as const) {
      const buffer = await encodeUnderBudget(input, width, format, maxBytes);
      const out = path.join(IMAGE_OUT, `library-${width}.${format}`);
      await writeFile(out, buffer);
      console.log(`${path.relative(process.cwd(), out)}  ${(buffer.length / 1024).toFixed(1)} KB / ${Math.round(maxBytes / 1024)} KB`);
    }
  }
}

async function writeIco(destination: string, pngs: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6 + pngs.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  const entries = pngs.map(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header.writeUInt8(size === 256 ? 0 : size, entry);
    header.writeUInt8(size === 256 ? 0 : size, entry + 1);
    header.writeUInt8(0, entry + 2);
    header.writeUInt8(0, entry + 3);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
    return data;
  });
  await writeFile(destination, Buffer.concat([header, ...entries]));
}

/** Off-white JPEG backdrop of the SL Book logo (sampled from the corners of the 2752×1536 source). */
const LOGO_BG = [238, 239, 235] as const;

/**
 * Colour-to-alpha against the off-white backdrop: alpha ramps with how much darker a pixel is than
 * the backdrop (max over channels), and the colour is un-blended so anti-aliased edges keep their
 * navy/gold hue instead of a white fringe. JPEG noise (< 8 levels) becomes fully transparent.
 */
function removeBackdrop(data: Buffer, channels: number) {
  const LOW = 8;
  const HIGH = 72;
  for (let i = 0; i < data.length; i += channels) {
    const d = Math.max(LOGO_BG[0] - data[i], LOGO_BG[1] - data[i + 1], LOGO_BG[2] - data[i + 2]);
    const a = Math.max(0, Math.min(1, (d - LOW) / (HIGH - LOW)));
    if (a === 0) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      continue;
    }
    if (a < 1) {
      for (let c = 0; c < 3; c += 1) {
        const v = LOGO_BG[c] - (LOGO_BG[c] - data[i + c]) / a;
        data[i + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
    data[i + 3] = Math.round(a * 255);
  }
}

/**
 * The wordmark ("SL-BOOK") overlaps the illustration's columns, so the mark is cut by clearing the
 * wordmark band (right of the central building, between the right-hand tower and the open book).
 * Coordinates are in the 2752×1536 source.
 */
const WORDMARK_REGION = { left: 1662, top: 620, bottom: 1120 } as const;

async function rawRgba(input: string) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

const fromRaw = (r: { data: Buffer; width: number; height: number; channels: number }) =>
  sharp(r.data, { raw: { width: r.width, height: r.height, channels: r.channels as 4 } });

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 } as const;
const PAPER = "#faf7f0";

async function trimmedPng(r: { data: Buffer; width: number; height: number; channels: number }) {
  return fromRaw(r).png().toBuffer().then((png) => sharp(png).trim({ background: TRANSPARENT, threshold: 10 }).png().toBuffer());
}

/** SL Book logo, mark, icons and default Open Graph image from assets-src/brand/sl-book-logo.jpg. */
async function processSlBook(input: string) {
  const logo = await rawRgba(input);
  removeBackdrop(logo.data, logo.channels);

  const mark = { ...logo, data: Buffer.from(logo.data) };
  for (let y = WORDMARK_REGION.top; y < Math.min(WORDMARK_REGION.bottom, mark.height); y += 1) {
    for (let x = WORDMARK_REGION.left; x < mark.width; x += 1) mark.data[(y * mark.width + x) * mark.channels + 3] = 0;
  }

  const logoPng = await trimmedPng(logo);
  const logoMeta = await sharp(logoPng).metadata();
  for (const width of [240, 480, 960]) {
    const resized = sharp(logoPng).resize({ width });
    const png = await resized.clone().png({ palette: true, quality: 90, effort: 10 }).toBuffer();
    const webp = await resized.clone().webp({ quality: 72, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer();
    await Promise.all([
      writeFile(path.join(BRAND_OUT, `sl-book-${width}.png`), png),
      writeFile(path.join(BRAND_OUT, `sl-book-${width}.webp`), webp),
    ]);
    console.log(`public/brand/sl-book-${width}.{png,webp}  ${(png.length / 1024).toFixed(1)} / ${(webp.length / 1024).toFixed(1)} KB`);
  }
  console.log(`logo trimmed to ${logoMeta.width}×${logoMeta.height} (aspect ${((logoMeta.width ?? 1) / (logoMeta.height ?? 1)).toFixed(3)})`);

  // Square, transparent mark (illustration only) with 4 % breathing room.
  const markTrim = await trimmedPng(mark);
  const mm = await sharp(markTrim).metadata();
  const side = Math.round(Math.max(mm.width ?? 0, mm.height ?? 0) * 1.08);
  const markSquare = await sharp(markTrim)
    .resize(side, side, { fit: "contain", background: TRANSPARENT })
    .png()
    .toBuffer();
  // 64/96: the 32px mobile header mark at 2x/3x (src/components/nav/Hero.tsx BrandMark).
  for (const width of [64, 96, 512]) {
    const resized = sharp(markSquare).resize(width, width);
    const png = await resized.clone().png({ palette: true, quality: 90, effort: 10 }).toBuffer();
    const webp = await resized.clone().webp({ quality: 72, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer();
    await Promise.all([
      writeFile(path.join(BRAND_OUT, `sl-book-mark-${width}.png`), png),
      writeFile(path.join(BRAND_OUT, `sl-book-mark-${width}.webp`), webp),
    ]);
  }

  // Icons: the mark on the paper colour (iOS and Android fill transparency with black/white).
  const onPaper = async (size: number, inner = size) =>
    sharp({ create: { width: size, height: size, channels: 4, background: PAPER } })
      .composite([{ input: await sharp(markSquare).resize(inner, inner).png().toBuffer(), gravity: "center" }])
      .png()
      .toBuffer();
  const icon512 = await onPaper(512);
  await Promise.all([
    writeFile(path.join(APP_OUT, "icon.png"), icon512),
    writeFile(path.join(APP_OUT, "apple-icon.png"), await onPaper(180, 164)),
    writeFile(path.join(ICON_OUT, "icon-192.png"), await onPaper(192)),
    writeFile(path.join(ICON_OUT, "icon-512.png"), icon512),
    // Maskable: keep the mark inside the 80 % safe zone.
    writeFile(path.join(ICON_OUT, "icon-maskable-512.png"), await onPaper(512, 400)),
  ]);
  const faviconPngs = await Promise.all(
    [16, 32, 48].map(async (size) => ({ size, data: await sharp(markSquare).resize(size, size).png().toBuffer() })),
  );
  await writeIco(path.join(APP_OUT, "favicon.ico"), faviconPngs);
  console.log("src/app/{icon,apple-icon}.png, favicon.ico, public/icons/* regenerated from the mark");

  // Mobile app (Expo): icon on paper, transparent splash + adaptive foreground (66 % safe zone).
  const MOBILE = path.join(process.cwd(), "mobile", "assets", "images");
  if (existsSync(MOBILE)) {
    const transparent = async (size: number, inner: number) =>
      sharp({ create: { width: size, height: size, channels: 4, background: TRANSPARENT } })
        .composite([{ input: await sharp(markSquare).resize(inner, inner).png().toBuffer(), gravity: "center" }])
        .png()
        .toBuffer();
    await Promise.all([
      writeFile(path.join(MOBILE, "icon.png"), await onPaper(1024, 900)),
      writeFile(path.join(MOBILE, "splash-icon.png"), await transparent(512, 512)),
      writeFile(path.join(MOBILE, "android-icon-foreground.png"), await transparent(1024, 660)),
      writeFile(path.join(MOBILE, "favicon.png"), await sharp(markSquare).resize(48, 48).png().toBuffer()),
    ]);
    console.log("mobile/assets/images/{icon,splash-icon,android-icon-foreground,favicon}.png regenerated");
  }

  // Default OG image: logo on the library photo with a paper overlay.
  const photo = path.join(IMAGE_OUT, "library-1920.webp");
  const background = await sharp(photo).resize(1200, 630, { fit: "cover", position: "centre" }).png().toBuffer();
  const overlay = Buffer.from(
    '<svg width="1200" height="630"><rect width="1200" height="630" fill="#faf7f0" fill-opacity="0.74"/><rect x="150" y="105" width="900" height="420" rx="32" fill="#faf7f0" fill-opacity="0.92" stroke="#1b2a4a" stroke-opacity="0.14" stroke-width="2"/></svg>',
  );
  const ogLogo = await sharp(logoPng).resize({ width: 820, height: 380, fit: "inside" }).png().toBuffer();
  const defaultOg = await sharp(background)
    .composite([{ input: overlay }, { input: ogLogo, gravity: "centre" }])
    .png({ palette: true, quality: 80, effort: 10 })
    .toBuffer();
  await writeFile(path.join(process.cwd(), "public", "og", "default.png"), defaultOg);
  console.log(`public/og/default.png  ${(defaultOg.length / 1024).toFixed(1)} KB`);
}

/** ANNEK logo + library background photo (originals kept outside the repo; pass --brand-src). */
async function processBrandAssets(brandSrc: string) {
  const backgroundPath = path.join(brandSrc, "UI background image.jpg");
  const annekPath = path.join(brandSrc, "Annek company logo", "logo.png");
  if (![backgroundPath, annekPath].every(existsSync)) {
    console.log("ANNEK / background originals not found; keeping the generated assets.");
    return;
  }
  const annekPng = await sharp(annekPath).png({ compressionLevel: 9 }).toBuffer();
  const annekWebp = await sharp(annekPath).webp({ quality: 88, effort: 6, alphaQuality: 100 }).toBuffer();
  await Promise.all([
    writeFile(path.join(BRAND_OUT, "annek.png"), annekPng),
    writeFile(path.join(BRAND_OUT, "annek.webp"), annekWebp),
  ]);
  await processBackground(backgroundPath);
}

async function main() {
  await ensureDirs();
  const brandSrc = path.resolve(argValue("--brand-src") ?? ".");
  await processBrandAssets(brandSrc);
  const slBookLogo = path.resolve(argValue("--logo-src") ?? path.join("assets-src", "brand", "sl-book-logo.jpg"));
  if (existsSync(slBookLogo)) await processSlBook(slBookLogo);
  else console.log("SL Book logo source not found; keeping the generated brand assets.");

  const levelsSrcArg = argValue("--levels-src") ?? argValue("--src");
  const levelsSrc = path.resolve(levelsSrcArg ?? "frondend images");
  if (existsSync(levelsSrc)) {
    const results = [];
    for (const job of LEVEL_JOBS) results.push(await processLevel(levelsSrc, job));
    const body = results
      .map((r) => `  ${r.name}: [${r.files.map((f) => `{ width: ${f.width}, height: ${f.height} }`).join(", ")}],`)
      .join("\n");
    await writeFile(
      MANIFEST,
      `// Generated by scripts/optimize-images.ts — do not edit by hand.\n` +
        `// Widths (desc) available at /images/levels/{level}-{width}.{webp,avif}.\n` +
        `export const LEVEL_IMAGE_FILES = {\n${body}\n} as const;\n`,
    );
    console.log(`wrote ${path.relative(process.cwd(), MANIFEST)}`);
  } else if (levelsSrcArg) {
    throw new Error(`Level image source directory not found: ${levelsSrc}`);
  } else {
    console.log("Level image source directory not found; keeping existing level assets.");
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
