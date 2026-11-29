import { siteConfig } from "@/config/site";
import { getSitemapData, parseSitemapId, sitemapChunk, sitemapEntries, sitemapIds } from "@/lib/seo/sitemap";

/**
 * Per-language sitemap chunks: /sitemap/ta-0.xml, /sitemap/en-0.xml … (≤ 10 000 URLs each), listed
 * by the index at /sitemap.xml. Refreshed by the `sitemap` cache tag on every admin publish /
 * edit / archive, with a 1-hour safety net (docs/09 §B8). A route handler rather than
 * app/sitemap.ts + generateSitemaps(): that convention also claims /sitemap.xml for itself.
 */
export const revalidate = 3600;

export async function generateStaticParams() {
  return sitemapIds(sitemapEntries(await getSitemapData())).map((id) => ({ file: `${id}.xml` }));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET(_request: Request, ctx: RouteContext<"/sitemap/[file]">) {
  const { file } = await ctx.params;
  const parsed = file.endsWith(".xml") ? parseSitemapId(file.slice(0, -4)) : null;
  if (!parsed) return new Response("Not found", { status: 404 });

  const urls = sitemapChunk(sitemapEntries(await getSitemapData()), parsed.lang, parsed.chunk, siteConfig.url);
  if (urls.length === 0 && parsed.chunk > 0) return new Response("Not found", { status: 404 });

  const body = urls
    .map((u) => {
      const alternates = Object.entries(u.alternates?.languages ?? {})
        .map(([hreflang, href]) => `<xhtml:link rel="alternate" hreflang="${esc(hreflang)}" href="${esc(String(href))}"/>`)
        .join("");
      const lastmod = u.lastModified ? `<lastmod>${new Date(u.lastModified).toISOString()}</lastmod>` : "";
      const priority = u.priority != null ? `<priority>${u.priority.toFixed(1)}</priority>` : "";
      return `<url><loc>${esc(u.url)}</loc>${alternates}${lastmod}${priority}</url>`;
    })
    .join("");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${body}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
