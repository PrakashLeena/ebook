export function Background() {
  return (
    <div aria-hidden className="site-background">
      <picture>
        <source
          type="image/avif"
          srcSet="/images/bg/library-828.avif 828w, /images/bg/library-1280.avif 1280w, /images/bg/library-1920.avif 1920w"
          sizes="100vw"
        />
        <source
          type="image/webp"
          srcSet="/images/bg/library-828.webp 828w, /images/bg/library-1280.webp 1280w, /images/bg/library-1920.webp 1920w"
          sizes="100vw"
        />
        <img
          src="/images/bg/library-1280.webp"
          srcSet="/images/bg/library-828.webp 828w, /images/bg/library-1280.webp 1280w, /images/bg/library-1920.webp 1920w"
          sizes="100vw"
          width={1280}
          height={853}
          alt=""
          fetchPriority="low"
          decoding="async"
        />
      </picture>
      <div className="site-background__overlay" />
    </div>
  );
}
