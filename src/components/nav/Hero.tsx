import Image from "next/image";

/** Site logo with transparent background. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/brand/logo.webp"
      alt="e-book"
      width={130}
      height={73}
      unoptimized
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
