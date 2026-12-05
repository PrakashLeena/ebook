import { SITE_NAME } from "@/shared/brand";

/** SL Book logo (public/brand/sl-book-*.png: transparent, trimmed; 960×597 intrinsic). */
export function Wordmark({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  return (
    // Plain <img>: tiny pre-optimized palette PNGs with a 1x/2x srcset — next/image would add a round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/sl-book-240.png"
      srcSet="/brand/sl-book-240.png 240w, /brand/sl-book-480.png 480w"
      sizes="90px"
      alt={SITE_NAME}
      width={240}
      height={149}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className={`h-10 w-auto object-contain ${className}`}
    />
  );
}

/**
 * Slim hero strip for "/" and "/[lang]" with the site logo and localized tagline.
 */
export function Hero({ tagline, lang }: { tagline: string; lang?: string }) {
  return (
    <div className="shrink-0 px-3 pt-2.5">
      <div className="hero-pattern card enter mx-auto flex max-w-[1040px] flex-wrap items-center gap-x-2.5 gap-y-0.5 py-1.5 pr-4 pl-3 sm:gap-x-3 sm:py-2">
        <Wordmark className="h-9 sm:h-10" />
        <p lang={lang} className="text-[13px] leading-snug font-semibold text-ink-2 sm:text-[15px]">
          {tagline}
        </p>
      </div>
    </div>
  );
}
