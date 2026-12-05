import { SITE_NAME } from "@/shared/brand";

/** SL Book logo (public/brand/sl-book-*.png: transparent, trimmed; 960×597 intrinsic). */
export function Wordmark({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  return (
    // Plain <img>: tiny pre-optimized palette PNGs with a 1x/2x srcset — next/image would add a round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/sl-book-240.png"
      srcSet="/brand/sl-book-240.png 240w, /brand/sl-book-480.png 480w"
      sizes="(min-width: 1024px) 71px, 55px"
      alt={SITE_NAME}
      width={240}
      height={149}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className={`h-10 w-auto object-contain ${className}`}
    />
  );
}
