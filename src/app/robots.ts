import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/shared/urls";

/** docs/08-seo.md §4. Private flows are also `noindex` on the pages themselves. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: ["*", "Googlebot", "Bingbot", "OAI-SearchBot", "GPTBot", "ChatGPT-User", "Google-Extended", "ClaudeBot", "Claude-Web", "PerplexityBot", "Applebot-Extended"],
        allow: "/",
        disallow: [
          "/admin", "/admin/", "/api/", "/api/admin/", "/*/checkout", "/*/payment",
          "/*/download", "/*/resend-link", "/*/library", "/*/login", "/*/account",
          "/*/search", "/*/elaborations$", "/*/elaborations?",
          "/*?*category=", "/*?*filter=", "/*?*term=", "/*?*source=",
        ],
      },
    ],
    sitemap: absoluteUrl(siteConfig.url, "/sitemap.xml"),
    host: siteConfig.url,
  };
}
