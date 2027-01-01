import { test } from "@playwright/test";
const SITE = "https://www.slbook.website";
const PAPER = process.env.M_PAPER ?? "/ta/paper/2026-al-physics-past-paper-tamil-medium";
test("measure", async ({ page }) => {
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await page.setViewportSize({ width: 390, height: 844 });
  let bytes = 0;
  page.on("response", async (r) => { const l = Number(r.headers()["content-length"] ?? 0); if (/\.(pdf|webp)/.test(r.url())) bytes += l; });
  const t0 = Date.now();
  await page.goto(SITE + PAGE_OR(PAPER), { waitUntil: "commit" });
  const kind = await page.waitForSelector('.pdf-viewer__scroll[data-state="ready"]', { timeout: 150_000 }).then(async () => (await page.locator('[data-page="1"] img').count()) ? "images" : "pdf.js").catch(() => "timeout");
  const firstPage = Date.now() - t0;
  const href = await page.locator("a[data-download]").first().getAttribute("href");
  console.log(JSON.stringify({ paper: PAPER, preview: kind, firstPageMs: firstPage, previewBytes: bytes, downloadHref: href }));
});
function PAGE_OR(p: string) { return p; }
