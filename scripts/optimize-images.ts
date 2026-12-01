/**
 * Generate optimized level, brand, background and Open Graph assets.
 *
 *   npm run images:optimize
 *   npm run images:optimize -- --levels-src ../level-image-originals
 *   npm run images:optimize -- --brand-src <directory> --levels-src <directory>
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

/** Make the near-neutral JPEG backdrop transparent while preserving colored logo strokes. */
async function transparentLogo(input: string): Promise<{ buffer: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += info.channels) {
    const red = data[i];
    const green = data[i + 1];
    const blue = data[i + 2];
    const brightness = (red + green + blue) / 3;
    const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
    if (brightness > 208 && spread < 24) {
      const alpha = Math.max(0, Math.min(255, Math.round(((232 - brightness) / 24) * 255)));
      data[i + 3] = Math.min(data[i + 3], alpha);
    }
  }
  return { buffer: Buffer.from(data), width: info.width, height: info.height };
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

async function processBrandAssets(brandSrc: string) {
  const logoPath = path.join(brandSrc, "website logo.jpeg");
  const backgroundPath = path.join(brandSrc, "UI background image.jpg");
  const annekPath = path.join(brandSrc, "Annek company logo", "logo.png");
  const inputs = [logoPath, backgroundPath, annekPath];
  if (inputs.some((input) => !existsSync(input))) {
    const outputs = [
      path.join(BRAND_OUT, "logo.png"),
      path.join(BRAND_OUT, "logo.webp"),
      path.join(BRAND_OUT, "annek.png"),
      path.join(BRAND_OUT, "annek.webp"),
      path.join(IMAGE_OUT, "library-828.avif"),
      path.join(IMAGE_OUT, "library-828.webp"),
      path.join(IMAGE_OUT, "library-1280.avif"),
      path.join(IMAGE_OUT, "library-1280.webp"),
      path.join(IMAGE_OUT, "library-1920.avif"),
      path.join(IMAGE_OUT, "library-1920.webp"),
      path.join(APP_OUT, "icon.png"),
      path.join(APP_OUT, "apple-icon.png"),
      path.join(APP_OUT, "favicon.ico"),
      path.join(ICON_OUT, "icon-192.png"),
      path.join(ICON_OUT, "icon-512.png"),
      path.join(ICON_OUT, "icon-maskable-512.png"),
      path.join(process.cwd(), "public", "og", "default.png"),
    ];
    if (outputs.every(existsSync)) {
      console.log("Brand source files not found; keeping the generated assets.");
      return;
    }
    throw new Error(`Required brand asset not found. Pass --brand-src <directory> containing all source assets.`);
  }

  const logo = await transparentLogo(logoPath);
  const logoImage = sharp(logo.buffer, { raw: { width: logo.width, height: logo.height, channels: 4 } }).trim({
    background: { r: 0, g: 0, b: 0, alpha: 0 },
    threshold: 1,
  });
  const logoPng = await logoImage
    .clone()
    .resize({ width: 720, withoutEnlargement: true })
    .png({ palette: true, quality: 85, effort: 10 })
    .toBuffer();
  const logoWebp = await sharp(logoPng)
    .resize({ width: 600, withoutEnlargement: true })
    .webp({ quality: 72, effort: 6, alphaQuality: 85 })
    .toBuffer();
  await Promise.all([
    writeFile(path.join(BRAND_OUT, "logo.png"), logoPng),
    writeFile(path.join(BRAND_OUT, "logo.webp"), logoWebp),
  ]);
  console.log(`public/brand/logo.png  ${(logoPng.length / 1024).toFixed(1)} KB`);
  console.log(`public/brand/logo.webp  ${(logoWebp.length / 1024).toFixed(1)} KB`);

  const mark = sharp(logo.buffer, { raw: { width: logo.width, height: logo.height, channels: 4 } })
    .extract({ left: 60, top: 0, width: Math.min(740, logo.width - 60), height: Math.min(714, logo.height) })
    .resize(512, 512, { fit: "contain", background: "#faf7f0" });
  const icon512 = await mark.clone().png().toBuffer();
  const icon192 = await mark.clone().resize(192, 192).png().toBuffer();
  const icon180 = await mark.clone().resize(180, 180).png().toBuffer();
  const iconMaskable = await sharp({
    create: { width: 512, height: 512, channels: 4, background: "#faf7f0" },
  })
    .composite([{ input: await mark.clone().resize(400, 400).png().toBuffer(), gravity: "center" }])
    .png()
    .toBuffer();
  await Promise.all([
    writeFile(path.join(APP_OUT, "icon.png"), icon512),
    writeFile(path.join(APP_OUT, "apple-icon.png"), icon180),
    writeFile(path.join(ICON_OUT, "icon-192.png"), icon192),
    writeFile(path.join(ICON_OUT, "icon-512.png"), icon512),
    writeFile(path.join(ICON_OUT, "icon-maskable-512.png"), iconMaskable),
  ]);

  const faviconPngs = await Promise.all(
    [16, 32, 48].map(async (size) => ({
      size,
      data: await mark.clone().resize(size, size).png().toBuffer(),
    })),
  );
  await writeIco(path.join(APP_OUT, "favicon.ico"), faviconPngs);

  const annekPng = await sharp(annekPath).png({ compressionLevel: 9 }).toBuffer();
  const annekWebp = await sharp(annekPath).webp({ quality: 88, effort: 6, alphaQuality: 100 }).toBuffer();
  await Promise.all([
    writeFile(path.join(BRAND_OUT, "annek.png"), annekPng),
    writeFile(path.join(BRAND_OUT, "annek.webp"), annekWebp),
  ]);
  console.log(`public/brand/annek.png  ${(annekPng.length / 1024).toFixed(1)} KB`);
  console.log(`public/brand/annek.webp  ${(annekWebp.length / 1024).toFixed(1)} KB`);

  await processBackground(backgroundPath);

  const background = await sharp(backgroundPath).resize(1200, 630, { fit: "cover", position: "centre" }).png().toBuffer();
  const overlay = Buffer.from(
    '<svg width="1200" height="630"><rect width="1200" height="630" fill="#faf7f0" fill-opacity="0.74"/><rect x="215" y="130" width="770" height="370" rx="32" fill="#faf7f0" fill-opacity="0.90" stroke="#1b2a4a" stroke-opacity="0.14" stroke-width="2"/></svg>',
  );
  const ogLogo = await sharp(logoPng).resize({ width: 570, height: 318, fit: "inside" }).png().toBuffer();
  const defaultOg = await sharp(background)
    .composite([
      { input: overlay },
      { input: ogLogo, gravity: "centre" },
    ])
    .png({ palette: true, quality: 70, effort: 10 })
    .toBuffer();
  await mkdir(path.join(process.cwd(), "public", "og"), { recursive: true });
  await writeFile(path.join(process.cwd(), "public", "og", "default.png"), defaultOg);
  console.log(`public/og/default.png  ${(defaultOg.length / 1024).toFixed(1)} KB`);
}

async function main() {
  await ensureDirs();
  const brandSrc = path.resolve(argValue("--brand-src") ?? ".");
  await processBrandAssets(brandSrc);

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
