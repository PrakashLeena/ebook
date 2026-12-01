import type { Metadata, Viewport } from "next";

import { siteConfig } from "@/config/site";

/** Shared by every root layout ((home), [lang], admin). Phase 8 adds localized SEO metadata. */
export const baseMetadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: { default: siteConfig.name, template: `%s · ${siteConfig.name}` },
  description: "Free Sri Lankan past papers in Tamil, English and Sinhala, plus e-books.",
  formatDetection: { telephone: false },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: "Free Sri Lankan past papers in Tamil, English and Sinhala, plus e-books.",
    images: [{ url: "/og/default.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: "Free Sri Lankan past papers in Tamil, English and Sinhala, plus e-books.",
    images: ["/og/default.png"],
  },
};

export const baseViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1B2A4A",
};
