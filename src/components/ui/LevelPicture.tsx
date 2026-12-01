import { getImageProps } from "next/image";

import { LEVEL_IMAGE_FILES } from "@/config/levelImages.generated";
import type { Level } from "@/shared/i18n/locales";

/** docs/09 §A4: phones get ~92vw, desktop cards are ~340px wide. */
const SIZES = "(max-width:640px) 92vw, 340px";

const srcSet = (level: Level, ext: "avif" | "webp") =>
  LEVEL_IMAGE_FILES[level].map((f) => `/images/levels/${level}-${f.width}.${ext} ${f.width}w`).join(", ");

/**
 * Pre-optimised level image (scripts/optimize-images.ts): AVIF with WebP fallback, served as
 * static files — no Image Optimization round-trip. The image is decorative: its baked-in English
 * text is never relied on; the localized HTML title next to it is the real heading.
 * Only the first card passes `priority` (fetchPriority=high, eager); the others stay lazy.
 */
export function LevelPicture({ level, priority = false }: { level: Level; priority?: boolean }) {
  const [largest] = LEVEL_IMAGE_FILES[level];
  const { props } = getImageProps({
    src: `/images/levels/${level}-${largest.width}.webp`,
    width: largest.width,
    height: largest.height,
    alt: "",
    sizes: SIZES,
    unoptimized: true,
    loading: priority ? "eager" : "lazy",
    fetchPriority: priority ? "high" : undefined,
  });

  return (
    <picture>
      <source type="image/avif" srcSet={srcSet(level, "avif")} sizes={SIZES} />
      <img {...props} srcSet={srcSet(level, "webp")} sizes={SIZES} alt="" aria-hidden />
    </picture>
  );
}
