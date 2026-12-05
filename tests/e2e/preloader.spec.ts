import { PRELOADER_BG, PRELOADER_LIFT } from "../../src/config/preloader";

import { expect, ownConsoleErrors, test } from "./fixtures";

// docs/12 §1.2, docs/13 A2 — the intro video on the first-ever visit, home entry pages only.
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

type PlState = { shownAt: number; playingAt?: number; posterAt?: number };
const plState = () => (window as unknown as { __slbPl: PlState }).__slbPl;

test("preloader | first-ever visit: video overlay, gone by end / playing + 3.4 s, ≤ 5 s cap; never again in this browser", async ({ page, context, baseURL }) => {
  // The overlay is a child of <html> built before hydration: React must not complain about it.
  const errors = ownConsoleErrors(page, new URL(baseURL!).origin);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(true);
  await expect(page.locator(".preloader video")).toBeAttached();
  await expect(page.locator("main")).toBeAttached(); // content still renders underneath
  expect(await page.evaluate(() => localStorage.getItem("slb_pl_seen"))).toBe("1");

  const gone = await page.evaluate(goneAt);
  const st = await page.evaluate(plState);
  expect(gone).toBeLessThanOrEqual(5000);
  // The timer runs from the first `playing` (docs/14 R0.1): fade at its end or playing + 3.4 s.
  expect(st.playingAt).toBeDefined();
  expect(gone - st.playingAt!).toBeLessThanOrEqual(3400 + 300 + 250);
  await expect(page.locator(".preloader")).toHaveCount(0);
  // Hydrated and interactive: the language card navigates client-side.
  await page.locator('a[href="/en"]').first().click();
  await expect(page).toHaveURL(/\/en$/);
  expect(errors).toEqual([]);

  // Another full load of a home page, and a new tab (new session) in the same browser: never again.
  await page.goto("/ta", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(false);
  const tab = await context.newPage();
  await tab.goto("/", { waitUntil: "domcontentloaded" });
  expect(await tab.evaluate(isOn)).toBe(false);
  await expect(tab.locator(".preloader")).toHaveCount(0);
});

test("preloader | overlay is the video's own colour edge to edge (no box)", async ({ page }) => {
  await page.goto("/si", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".preloader")).toBeAttached();
  const { overlay, canvas, corners } = await page.evaluate(async () => {
    const box = document.querySelector<HTMLElement>(".preloader")!;
    const cv = box.querySelector("canvas")!;
    // Wait for a few decoded frames.
    await new Promise((r) => setTimeout(r, 700));
    const g = cv.getContext("2d")!;
    const px = (x: number, y: number) => Array.from(g.getImageData(x, y, 1, 1).data.slice(0, 3));
    const cs = getComputedStyle(cv);
    return {
      overlay: getComputedStyle(box).backgroundColor,
      canvas: [cs.borderTopWidth, cs.borderRadius, cs.boxShadow, cs.filter, cs.mixBlendMode],
      corners: [px(2, 2), px(cv.width - 3, 2), px(2, cv.height - 3), px(cv.width - 3, cv.height - 3)],
    };
  });
  const hex = PRELOADER_BG.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
  expect(overlay).toBe(`rgb(${hex.join(", ")})`);
  expect(canvas).toEqual(["0px", "0px", "none", `brightness(${PRELOADER_LIFT})`, "multiply"]);
  // The decoded corners are near the overlay colour, and the lift takes them to white, so after
  // multiply they show as the overlay colour itself (within 1%).
  for (const c of corners) {
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(c[i] - hex[i])).toBeLessThanOrEqual(8);
      expect(Math.min(255, c[i] * PRELOADER_LIFT)).toBeGreaterThanOrEqual(252);
    }
  }
});

test("preloader | slow start: not playing within 1.2 s → poster ~600 ms, then gone", async ({ page }) => {
  // Hold the video files back so the video cannot start in time.
  await page.route(/\/preloader\/preloader\.(webm|mp4)$/, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => {});
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(true);
  // Record the switch to the poster as it happens (it lasts only ~600 ms).
  const sawPoster = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const html = document.documentElement;
        const check = () => {
          if (html.dataset.pl === "poster" && !document.querySelector(".preloader")) resolve(true);
          else if (!html.classList.contains("pl-on")) resolve(false);
        };
        check();
        new MutationObserver(check).observe(html, { attributes: true, childList: true });
      }),
  );
  expect(await sawPoster).toBe(true);
  const gone = await page.evaluate(goneAt);
  const st = await page.evaluate(plState);
  expect(st.playingAt).toBeUndefined();
  expect(st.posterAt! - st.shownAt).toBeGreaterThanOrEqual(1150);
  expect(st.posterAt! - st.shownAt).toBeLessThanOrEqual(1600);
  expect(gone - st.posterAt!).toBeLessThanOrEqual(800);
  expect(await page.evaluate(isOn)).toBe(false);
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

test("preloader | never on a deep link (and that visit does not use up the first one), nor without JavaScript", async ({ browser, page }) => {
  for (const path of ["/en/books", "/ta/al/bio-maths/physics", "/si/terms", "/en/checkout/000000000000000000000000"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(isOn), path).toBe(false);
    await expect(page.locator(".preloader"), path).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("slb_pl_seen")), path).toBeNull();
  }
  // The same visitor then opens a home page: still their first time there.
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(isOn)).toBe(true);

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
