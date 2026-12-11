import { expect, test } from "./fixtures";

/**
 * docs/20 U6 — the language page "/": the three quick buttons (Books, Videos, MCQ Practice) and the
 * search bar. No cookie → the inline three-language chooser; `ebook_lang` cookie → straight there.
 * "/" stays zero-scroll (360×640, 390×844) and static (the cookie is only read in the browser).
 */
const quick = (page: import("@playwright/test").Page) => page.locator("nav[data-home-shortcuts] a[data-quick]");

test("the page is static and keeps zero scroll with search + 5 shortcuts", async ({ page, request }) => {
  const res = await request.get("/");
  expect(res.headers()["cache-control"] ?? "").toMatch(/s-maxage/);
  expect(res.headers()["set-cookie"]).toBeUndefined();
  for (const [w, h] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `vertical scroll at ${w}×${h}`).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal scroll at ${w}`).toBe(true);
    await expect(page.getByRole("combobox")).toBeVisible();
    await expect(quick(page)).toHaveCount(3);
  }
});

test("just loading '/' never sets the language cookie (no prefetch of /en/… pages)", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  expect((await context.cookies()).find((c) => c.name === "ebook_lang")).toBeUndefined();
});

test("opening a medium page remembers it, and static pages carry no Set-Cookie", async ({ page, context, request }) => {
  expect((await request.get("/ta")).headers()["set-cookie"]).toBeUndefined();
  await page.goto("/si");
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === "ebook_lang")?.value).toBe("si");
});

test("quick buttons fit at 360 (no overflow, equal heights)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  const m = await quick(page).evaluateAll((els) => els.map((a) => ({ h: a.getBoundingClientRect().height, o: a.scrollWidth - a.clientWidth })));
  expect(m.length).toBe(3);
  for (const b of m) expect(b.o).toBeLessThanOrEqual(0);
  expect(Math.max(...m.map((b) => b.h)) - Math.min(...m.map((b) => b.h))).toBeLessThanOrEqual(1);
});

const KINDS = [
  { i: 0, path: (l: string) => `/${l}/elaborations?type=notes` },
  { i: 1, path: (l: string) => `/${l}/elaborations?type=video` },
  { i: 2, path: (l: string) => `/${l}/practice` },
] as const;

test.describe("fresh visitor (no ebook_lang cookie)", () => {
  for (const k of KINDS) {
    test(`quick button ${k.i} opens the language chooser`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await quick(page).nth(k.i).click();
      await expect(page).toHaveURL(/\/$/);
      const chooser = page.locator("[data-home-chooser] a");
      await expect(chooser).toHaveCount(3);
      for (const l of ["ta", "en", "si"]) await expect(page.locator(`[data-home-chooser] a[href="${k.path(l)}"]`)).toBeVisible();
      await page.locator(`[data-home-chooser] a[href="${k.path("si")}"]`).click();
      if (k.i === 2) await expect(page).toHaveURL(/\/si\/practice$/);
      else await expect(page).toHaveURL(new RegExp(`/si/login\\?next=${encodeURIComponent(k.path("si")).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    });
  }
});

test.describe("returning visitor (ebook_lang cookie)", () => {
  for (const k of KINDS) {
    test(`quick button ${k.i} goes straight to the saved medium`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "ebook_lang", value: "ta", url: baseURL! }]);
      await page.goto("/");
      await quick(page).nth(k.i).click();
      if (k.i === 2) await expect(page).toHaveURL(/\/ta\/practice$/);
      else await expect(page).toHaveURL(new RegExp(`/ta/login\\?next=${encodeURIComponent(k.path("ta")).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    });
  }
});

test.describe("search", () => {
  test("no medium chosen: searches every language and the result opens its own /[lang] page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const box = page.getByRole("combobox");
    await box.click();
    await box.fill("physics");
    const first = page.getByRole("option").first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    const href = await first.getAttribute("href");
    expect(href).toMatch(/^\/(ta|en|si)\//);
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  });

  test("with a saved medium it searches that medium only", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "ebook_lang", value: "ta", url: baseURL! }]);
    await page.goto("/");
    const box = page.getByRole("combobox");
    await box.click();
    await box.fill("physics");
    await expect(page.getByRole("option").first()).toBeVisible({ timeout: 20_000 });
    const hrefs = await page.getByRole("option").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h.startsWith("/ta/")).toBe(true);
  });

  test("Enter opens the full search page of the best match's language", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox");
    await box.click();
    await box.fill("physics");
    await expect(page.getByRole("option").first()).toBeVisible({ timeout: 20_000 });
    await box.press("Enter");
    await expect(page).toHaveURL(/\/(ta|en|si)\/(search\?q=physics|al\/|ol\/|paper\/|elaboration)/);
  });
});
