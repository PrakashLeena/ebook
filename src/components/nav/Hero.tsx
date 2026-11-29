import { siteConfig } from "@/config/site";

/** "e-book" with the red margin-line hyphen. */
export function Wordmark({ className = "" }: { className?: string }) {
  const [first, ...rest] = siteConfig.name.split("-");
  return (
    <span className={`font-extrabold tracking-tight text-ink ${className}`}>
      {first}
      {rest.length > 0 ? (
        <>
          <span className="text-margin">-</span>
          {rest.join("-")}
        </>
      ) : null}
    </span>
  );
}

/**
 * Slim hero strip for "/" and "/[lang]" (docs/09 §A1): wordmark + one-line tagline over a faint
 * ruled-paper CSS pattern — zero image bytes.
 */
export function Hero({ tagline, lang }: { tagline: string; lang?: string }) {
  return (
    <div className="shrink-0 px-3 pt-2.5">
      <div className="hero-pattern card enter mx-auto flex max-w-[1040px] flex-wrap items-baseline gap-x-2.5 gap-y-0.5 py-2 pr-4 pl-9 sm:gap-x-3 sm:py-3.5">
        <Wordmark className="text-xl leading-tight sm:text-[26px]" />
        <p lang={lang} className="text-[13px] leading-snug font-semibold text-ink-2 sm:text-[15px]">
          {tagline}
        </p>
      </div>
    </div>
  );
}
