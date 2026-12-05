import { SITE_NAME } from "@/shared/brand";

/**
 * Header logo (docs/13 A1): the combined logo — illustration + "SL-BOOK" wordmark — at every
 * width, as one <img srcset>. 44px tall on phones and tablets (the wordmark's capitals are ~20%
 * of the logo's height, so 40px left them at 8px; 44px is the doc's fallback), 48px from 1024px.
 * Rendered width = height × 960/597: 71px below 1024px, 77px from 1024px.
 */
export function HeaderLogo() {
  return (
    // Static pre-sized webp files with their own srcset; next/image would add a loader round trip.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/sl-book-240.webp"
      srcSet="/brand/sl-book-240.webp 240w, /brand/sl-book-480.webp 480w, /brand/sl-book-960.webp 960w"
      sizes="(min-width: 1024px) 77px, 71px"
      alt={SITE_NAME}
      width={240}
      height={149}
      decoding="async"
      className="block h-11 w-auto shrink-0 lg:h-12"
    />
  );
}
