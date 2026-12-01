import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/shared/urls";

/** docs/08-seo.md §4. Private flows are also `noindex` on the pages themselves. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/*/checkout", "/*/payment", "/*/download", "/*/resend-link"],
      },
    ],
    sitemap: absoluteUrl(siteConfig.url, "/sitemap.xml"),
    host: siteConfig.url,
  };
}
