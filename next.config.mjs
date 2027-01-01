// @ts-check
/**
 * Security headers per docs/06-security.md §7.
 * The R2 public (CDN) origin is built from NEXT_PUBLIC_R2_PUBLIC_BASE_URL.
 */

const isDev = process.env.NODE_ENV !== "production";

/** @returns {string} origin of the public R2 custom domain, or "" if unset/invalid */
function r2PublicOrigin() {
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

const r2Origin = r2PublicOrigin();

/**
 * Non-localhost hosts we are reached on in development (e.g. a cloudflared quick tunnel for
 * PayHere testing) — taken from NEXT_PUBLIC_SITE_URL / AUTH_URL, never hard-coded.
 */
function devTunnelHosts() {
  const hosts = new Set();
  for (const raw of [process.env.NEXT_PUBLIC_SITE_URL, process.env.AUTH_URL]) {
    if (!raw) continue;
    try {
      const host = new URL(raw).hostname;
      if (host !== "localhost" && host !== "127.0.0.1") hosts.add(host);
    } catch {
      /* ignored: env validation reports bad URLs */
    }
  }
  return [...hosts];
}
/** Self-hosted script fonts (src/app/fonts.ts); must match the @font-face URLs in globals.css. */
const SCRIPT_FONT_URL = { ta: "/fonts/noto-sans-tamil-v1.woff2", si: "/fonts/noto-sans-sinhala-v1.woff2" };

const payhere = "https://www.payhere.lk https://sandbox.payhere.lk";
const turnstile = "https://challenges.cloudflare.com";

const csp = [
  "default-src 'self'",
  "media-src 'self' data: blob:",
  // 'unsafe-eval' only in dev (React dev tooling). Drop 'unsafe-inline' if moving to nonce CSP.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${turnstile} ${payhere}`,
  "style-src 'self' 'unsafe-inline'",
  // www.payhere.lk: PayHere's official payment-methods banner (required on store/checkout pages).
  `img-src 'self' data: blob: https://www.payhere.lk${r2Origin ? ` ${r2Origin}` : ""}`,
  "font-src 'self'",
  // r2Origin: the paper page's pdf.js preview reads the free PDF straight from the CDN (docs/18 S3).
  `connect-src 'self' https://*.r2.cloudflarestorage.com${r2Origin ? ` ${r2Origin}` : ""} ${turnstile}`,
  // 'self': the elaboration viewer's sandboxed frame (/api/elaborations/[id]/frame, docs/15 P1.4).
  `frame-src 'self' ${turnstile} ${payhere}`,
  // The paid-download form POST redirects (303) to a presigned R2 URL — form-action covers redirects.
  `form-action 'self' ${payhere} https://*.r2.cloudflarestorage.com`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  {
    key: "Permissions-Policy",
    value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://www.payhere.lk")',
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }, // PayHere popup SDK
];

/** @type {import("next").NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Lets `next dev` serve HMR / dev assets when opened through the tunnel host.
  allowedDevOrigins: devTunnelHosts(),
  experimental: {
    // Several root layouts ((home), [lang], admin) → one 404 page for unmatched URLs.
    globalNotFound: true,
    // forbidden() → admin/forbidden.tsx for logged-in non-admins.
    authInterrupts: true,
  },
  images: {
    // Book covers come from the public R2 custom domain.
    remotePatterns: r2Origin ? [new URL(`${r2Origin}/**`)] : [],
  },
  // cacheComponents is intentionally OFF: the spec uses route-segment `revalidate`
  // + unstable_cache/revalidateTag (docs/01-architecture.md §5), which errors under it.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      ...["/admin/:path*", "/api/:path*"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      // The elaboration frame sets its own sandbox CSP + X-Frame-Options: SAMEORIGIN (it is framed by
      // our viewer), so the site-wide CSP / DENY must not be added to it.
      { source: "/:path((?!api/elaborations/[^/]+/frame$).*)", headers: securityHeaders },
      {
        source: "/api/elaborations/:id/frame",
        headers: securityHeaders.filter((h) => h.key !== "Content-Security-Policy" && h.key !== "X-Frame-Options"),
      },
      // Preload only the page language's script font (src/app/fonts.ts). An HTTP Link header acts
      // on documents only — a ReactDOM.preload() / <link> hint would also ride along in prefetched
      // RSC payloads and download the other script's font on every page.
      ...Object.entries(SCRIPT_FONT_URL).flatMap(([lang, href]) =>
        [`/${lang}`, `/${lang}/:path*`].map((source) => ({
          source,
          headers: [{ key: "Link", value: `<${href}>; rel=preload; as=font; type="font/woff2"; crossorigin` }],
        })),
      ),
      // Self-hosted script fonts have versioned names (src/app/fonts.ts) → cache forever.
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
