import { PDFDocument, StandardFonts } from "pdf-lib";

import { expect, ownConsoleErrors, test } from "./fixtures";

/**
 * docs/18 S3 — in-page pdf.js preview on the paper page, Download above and below it, and the
 * card preview actions (hover overlay with a mouse, 👁 on touch screens).
 * The CDN file is replaced by a local fixture PDF (page.route), so the test never depends on R2.
 */
const PAPER = "/ta/paper/2023-al-physics-past-paper-tamil-medium";
const SUBJECT = "/ta/al/bio-maths/physics";

async function fixturePdf(pages = 3): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([595, 842]).drawText(`Fixture page ${i}`, { x: 72, y: 760, size: 24, font });
  return Buffer.from(await doc.save());
}

test.beforeEach(async ({ page }) => {
  const pdf = await fixturePdf();
  await page.route(/\/free\/.+\.pdf(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      body: pdf,
      headers: { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*", "Content-Length": String(pdf.length) },
    }),
  );
});

test("preview | paper page renders page 1 with pdf.js; Download above and below", async ({ page, baseURL }) => {
  const errors = ownConsoleErrors(page, baseURL!);
  await page.setViewportSize({ width: 1280, height: 900 });
  const res = await page.goto(PAPER);
  expect(res?.status()).toBe(200);

  const viewer = page.locator("#preview");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(".pdf-viewer__scroll")).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  await expect(viewer.getByText(/1 \/ 3|Page 1 of 3/)).toBeVisible();

  // Page 1 was actually drawn (canvas has pixels, not a zero-size placeholder).
  const size = await viewer.locator('[data-page="1"] canvas').evaluate((c: HTMLCanvasElement) => ({ w: c.width, h: c.height }));
  expect(size.w).toBeGreaterThan(300);
  expect(size.h).toBeGreaterThan(size.w);

  // Every Download points at the counted, rate-limited redirect — never straight at the file.
  const hrefs = await page.locator('a[href^="/api/download/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThanOrEqual(2);
  expect(new Set(hrefs).size).toBe(1);
  const box = await viewer.boundingBox();
  const below = await page.locator('a[href^="/api/download/"]').last().boundingBox();
  expect(below!.y).toBeGreaterThan(box!.y + box!.height - 1);

  // Zoom re-renders wider.
  await viewer.getByRole("button", { name: /பெரிதாக்கு|Zoom in/ }).click();
  await expect
    .poll(async () => viewer.locator('[data-page="1"]').evaluate((d: HTMLElement) => d.getBoundingClientRect().width))
    .toBeGreaterThan(size.w / 2);

  expect(errors).toEqual([]);
});

test("preview | phone: viewer fills the screen, sticky Download, no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${PAPER}#preview`);
  const scroll = page.locator(".pdf-viewer__scroll");
  await expect(scroll).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  const h = await scroll.evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeGreaterThan(640 * 0.6);
  await expect(page.locator("#preview a[href^='/api/download/']")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("preview | cards: hover shows Preview + Download with a mouse", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(SUBJECT);
  const cover = page.locator(".paper-card__cover").first();
  await cover.hover();
  const overlay = cover.locator(".paper-card__hover");
  await expect(overlay).toHaveCSS("opacity", "1");
  await expect(overlay.locator('a[href$="#preview"]')).toHaveCount(1);
  await expect(overlay.locator('a[href^="/api/download/"]')).toHaveCount(1);
  await expect(cover.locator(".paper-card__eye")).toBeHidden();
});

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 } });
  test("preview | cards: 👁 on the cover opens the preview on touch screens", async ({ page }) => {
    await page.goto(SUBJECT);
    const eye = page.locator(".paper-card__eye").first();
    await expect(eye).toBeVisible();
    await expect(page.locator(".paper-card__hover").first()).toBeHidden();
    await eye.tap();
    await expect(page).toHaveURL(/\/paper\/.+#preview$/);
    await expect(page.locator(".pdf-viewer__scroll")).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  });
});
