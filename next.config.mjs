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
const payhere = "https://www.payhere.lk https://sandbox.payhere.lk";
const turnstile = "https://challenges.cloudflare.com";

const csp = [
  "default-src 'self'",
  // 'unsafe-eval' only in dev (React dev tooling). Drop 'unsafe-inline' if moving to nonce CSP.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${turnstile} ${payhere}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${r2Origin ? ` ${r2Origin}` : ""}`,
  "font-src 'self'",
  `connect-src 'self' https://*.r2.cloudflarestorage.com ${turnstile}`,
  `frame-src ${turnstile} ${payhere}`,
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
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
