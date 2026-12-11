import { PDFDocument, StandardFonts } from "pdf-lib";

import { expect, ownConsoleErrors, test } from "./fixtures";

/**
 * docs/18 S3 — in-page pdf.js preview on the paper page, Download above and below it, and the
 * card preview actions (hover overlay with a mouse, 👁 on touch screens).
 * The CDN file is replaced by a local fixture PDF (page.route), so the test never depends on R2.
 */
const SUBJECT = "/ta/al/bio-maths/physics";
/** Year hub: still uses the grid cards (hover pop-forward, docs/19 T3); the subject page uses year cards (docs/20 U2). */
const HUB = "/ta/al/past-papers/2023";
/** A live free paper of the subject (papers can be deleted — never hard-code one). */
let PAPER = "";
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto(SUBJECT);
  PAPER = (await page.locator(".year-row__thumb").first().getAttribute("href"))!;
  await page.close();
  expect(PAPER).toMatch(/^\/ta\/paper\//);
});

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
  await expect(viewer.getByText(/(^|\s)1 \/ \d+|Page 1 of \d+/).first()).toBeVisible();

  // Page 1 was actually drawn: a pdf.js canvas, or (docs/19 T5) the page image.
  const images = (await viewer.locator('[data-page="1"] img').count()) > 0;
  const size = images
    ? await viewer.locator('[data-page="1"] img').evaluate((i: HTMLImageElement) => ({ w: i.naturalWidth, h: i.naturalHeight }))
    : await viewer.locator('[data-page="1"] canvas').evaluate((c: HTMLCanvasElement) => ({ w: c.width, h: c.height }));
  expect(size.w).toBeGreaterThan(300);
  expect(size.h).toBeGreaterThan(size.w);

  // Every Download is the same link: the counted redirect, or (docs/19 T5) the CDN file stored as an attachment.
  const hrefs = await page.locator("a[data-download]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThanOrEqual(2);
  expect(new Set(hrefs).size).toBe(1);
  expect(hrefs[0]).toMatch(/^\/api\/download\/[a-f\d]{24}$|^https:\/\/.+\.pdf$/);
  const box = await viewer.boundingBox();
  const below = await page.locator("a[data-download]").last().boundingBox();
  expect(below!.y).toBeGreaterThan(box!.y + box!.height - 1);

  if (images) {
    // Page images: tap a page → full-screen view; zoom makes it wider; Esc closes.
    await viewer.locator('[data-page="1"] button').click();
    const zoomed = page.locator("dialog.page-zoom img");
    await expect(zoomed).toBeVisible();
    const w0 = await zoomed.evaluate((i) => i.getBoundingClientRect().width);
    await page.locator("dialog.page-zoom").getByRole("button", { name: /பெரிதாக்கு|Zoom in/ }).click();
    await expect.poll(() => zoomed.evaluate((i) => i.getBoundingClientRect().width)).toBeGreaterThan(w0 * 1.2);
    await page.keyboard.press("Escape");
    await expect(zoomed).toBeHidden();
  } else {
    // pdf.js zoom re-renders wider.
    await viewer.getByRole("button", { name: /பெரிதாக்கு|Zoom in/ }).click();
    await expect
      .poll(async () => viewer.locator('[data-page="1"]').evaluate((d: HTMLElement) => d.getBoundingClientRect().width))
      .toBeGreaterThan(size.w / 2);
  }

  expect(errors).toEqual([]);
});

test("preview | phone: viewer fills the screen, sticky Download, no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`${PAPER}#preview`);
  const scroll = page.locator(".pdf-viewer__scroll");
  await expect(scroll).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  const h = await scroll.evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeGreaterThan(640 * 0.6);
  await expect(page.locator("#preview a[data-download]")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("preview | cards: hover pops the card forward and shows only Preview (docs/19 T3)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(HUB);
  const card = page.locator(".paper-card").first();
  const cover = card.locator(".paper-card__cover");
  await cover.hover();
  const overlay = cover.locator(".paper-card__hover");
  await expect(overlay).toHaveCSS("opacity", "1");
  await expect(overlay.locator("a")).toHaveCount(1);
  await expect(overlay.locator('a[href$="#preview"]')).toHaveCount(1);
  await expect(cover.locator(".paper-card__eye")).toBeHidden();
  await page.waitForTimeout(250);
  // matrix(1.03, 0, 0, 1.03, 0, -4)
  const m = await card.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform));
  expect(m.a).toBeCloseTo(1.03, 2);
  expect(m.f).toBeCloseTo(-4, 0);
  // Keyboard focus gives the same state.
  await page.mouse.move(0, 0);
  await card.locator("a[data-download]").focus();
  await expect(overlay).toHaveCSS("opacity", "1");
});

test.describe("reduced motion", () => {
  test.use({ colorScheme: "light" });
  test("preview | cards: no transform with prefers-reduced-motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(HUB);
    const card = page.locator(".paper-card").first();
    await card.locator(".paper-card__cover").hover();
    await expect(card.locator(".paper-card__hover")).toHaveCSS("opacity", "1");
    expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  });
});

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 } });
  test("preview | year rows: 👁 opens the preview on touch screens (docs/20 U2)", async ({ page }) => {
    await page.goto(SUBJECT);
    const rowEye = page.locator(".year-row__eye").first();
    await expect(rowEye).toBeVisible();
    const href = await rowEye.getAttribute("href");
    expect(href).toMatch(/\/paper\/.+#preview$/);
  });
  test("preview | cards: 👁 on the cover opens the preview on touch screens", async ({ page }) => {
    await page.goto(HUB);
    const eye = page.locator(".paper-card__eye").first();
    await expect(eye).toBeVisible();
    await expect(page.locator(".paper-card__hover").first()).toBeHidden();
    await eye.tap();
    await expect(page).toHaveURL(/\/paper\/.+#preview$/);
    await expect(page.locator(".pdf-viewer__scroll")).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
  });
});
