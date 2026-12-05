import { expect, test } from "./fixtures";

// docs/12 §1.2 — the intro video on the first full page load of a browser session.
test.use({ preloader: true });

const isOn = () => document.documentElement.classList.contains("pl-on");
/** performance.now() at the moment html.pl-on is removed (MutationObserver, no polling lag). */
const goneAt = () =>
  new Promise<number>((resolve) => {
    const html = document.documentElement;
    if (!html.classList.contains("pl-on")) return resolve(performance.now());
    new MutationObserver((_, obs) => {
      if (html.classList.contains("pl-on")) return;
      obs.disconnect();
      resolve(performance.now());
    }).observe(html, { attributes: true, attributeFilter: ["class"] });
  });

test("preloader | first visit: video overlay, gone ≤ 3.3 s; next full load: none", async ({ page }) => {
  // The overlay is a child of <html> built before hydration: React must not complain about it.
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(true);
  await expect(page.locator(".preloader video")).toBeAttached();
  await expect(page.locator("main")).toBeAttached(); // content still renders underneath

  expect(await page.evaluate(goneAt)).toBeLessThanOrEqual(3300);
  await expect(page.locator(".preloader")).toHaveCount(0);
  // Hydrated and interactive: the language card navigates client-side.
  await page.locator('a[href="/en"]').first().click();
  await expect(page).toHaveURL(/\/en$/);
  expect(errors).toEqual([]);

  // Same session, another full page load (different root layout): never again.
  await page.goto("/en/books", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(false);
  await expect(page.locator(".preloader")).toHaveCount(0);
});

test("preloader | Skip / tap hides it at once", async ({ page }) => {
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".preloader__skip")).toBeVisible();
  const t0 = await page.evaluate(() => performance.now());
  const gone = page.evaluate(goneAt);
  await page.locator(".preloader__skip").click();
  expect((await gone) - t0).toBeLessThan(800);
});

test("preloader | reduced motion: poster only, ~600 ms", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => document.documentElement.dataset.pl)).toBe("poster");
  await expect(page.locator(".preloader video")).toHaveCount(0);
  const gone = await page.evaluate(goneAt);
  const shownAt = await page.evaluate(() => (window as unknown as { __slbPl: { shownAt: number } }).__slbPl.shownAt);
  // 600 ms timer; allow for the timer landing late while hydration keeps the main thread busy.
  expect(gone - shownAt).toBeLessThanOrEqual(800);
  await context.close();
});

test("preloader | never on excluded routes or without JavaScript", async ({ browser, page }) => {
  // Checkout redirects to /en/login when signed out — both are excluded.
  await page.goto("/en/checkout/000000000000000000000000", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(false);
  expect(await page.evaluate(() => sessionStorage.getItem("slb_pl"))).toBeNull();

  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const p2 = await noJs.newPage();
  await p2.goto("/");
  expect(await p2.locator("html").getAttribute("class")).not.toContain("pl-on");
  await expect(p2.locator(".preloader")).toHaveCount(0);
  await noJs.close();
});

test("preloader | assets are small and served", async ({ request }) => {
  for (const [file, max] of [
    ["/preloader/preloader.webm", 350 * 1024],
    ["/preloader/preloader.mp4", 500 * 1024],
    ["/preloader/preloader-poster.webp", 25 * 1024],
  ] as const) {
    const res = await request.get(file);
    expect(res.status(), file).toBe(200);
    expect((await res.body()).length, file).toBeLessThanOrEqual(max);
  }
});
