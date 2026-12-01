import { siteConfig } from "@/config/site";
import { getSitemapData, sitemapEntries, sitemapIds } from "@/lib/seo/sitemap";
import { absoluteUrl } from "@/shared/urls";

/** Sitemap index → the per-language chunks served by src/app/sitemap.ts (docs/09 §B8). */
export const revalidate = 3600;

export async function GET() {
  const data = await getSitemapData();
  const entries = sitemapEntries(data);
  const lastmod = data.resources.reduce((a, r) => (r.updatedAt > a ? r.updatedAt : a), "");
  const items = sitemapIds(entries)
    .map((id) => `<sitemap><loc>${absoluteUrl(siteConfig.url, `/sitemap/${id}.xml`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</sitemap>`)
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
