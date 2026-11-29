import type { Metadata, Viewport } from "next";

import { siteConfig } from "@/config/site";

/** Shared by every root layout ((home), [lang], admin). Phase 8 adds localized SEO metadata. */
export const baseMetadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.name, template: `%s · ${siteConfig.name}` },
};

export const baseViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF7F0",
};
