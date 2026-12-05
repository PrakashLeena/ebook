import { SITE_NAME } from "@/shared/brand";

/**
 * Header logo. Phones (< 640px): the full logo's lettering is illegible at 34px tall, so they get
 * the illustration only (32px, sl-book-mark-{64,96}.png) next to the name as real text. One
 * <picture> so each screen downloads a single image.
 */
export function HeaderLogo() {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <picture className="shrink-0">
        <source
          media="(min-width: 640px)"
          srcSet="/brand/sl-book-240.png 240w, /brand/sl-book-480.png 480w"
          sizes="(min-width: 1024px) 71px, 55px"
          width={240}
          height={149}
        />
        <img
          src="/brand/sl-book-mark-64.png"
          srcSet="/brand/sl-book-mark-64.png 2x, /brand/sl-book-mark-96.png 3x"
          alt={SITE_NAME}
          width={32}
          height={32}
          decoding="async"
          className="block size-8 object-contain sm:h-[34px] sm:w-auto lg:h-11"
        />
      </picture>
      <span aria-hidden lang="en" className="text-base leading-none font-bold whitespace-nowrap text-ink sm:hidden">
        {SITE_NAME}
      </span>
    </span>
  );
}
