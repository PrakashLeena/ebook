import { siteConfig } from "@/config/site";
import { getSitemapData, SITEMAP_CHUNK, sitemapEntries, sitemapIds } from "@/lib/seo/sitemap";
import { absoluteUrl } from "@/shared/urls";

/** Sitemap index → the per-language chunks served by src/app/sitemap.ts (docs/09 §B8). */
export const revalidate = 3600;

export async function GET() {
  const data = await getSitemapData();
  const entries = sitemapEntries(data);
  const counts = new Map<string, number>();
  const dates = new Map<string, string>();
  for (const e of entries) {
    const count = counts.get(e.lang) ?? 0;
    const id = `${e.lang}-${Math.floor(count / SITEMAP_CHUNK)}`;
    counts.set(e.lang, count + 1);
    if (e.lastModified && e.lastModified > (dates.get(id) ?? "")) dates.set(id, e.lastModified);
  }
  const items = sitemapIds(entries)
    .map((id) => {
      const lastmod = dates.get(id);
      return `<sitemap><loc>${absoluteUrl(siteConfig.url, `/sitemap/${id}.xml`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</sitemap>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
