import { expect, test } from "./fixtures";

/**
 * docs/19 T6 — MCQ Practice is the 5th home shortcut (phones 2 + 3, desktop one row) and opens the
 * medium's practice hub (level → subject → year, Start buttons). /[lang] stays zero-scroll.
 */
for (const lang of ["ta", "en", "si"] as const) {
  for (const width of [320, 360, 390, 1280] as const) {
    test(`layout | ${lang} | home practice shortcut | ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 640 ? 640 : 800 });
      await page.goto(`/${lang}`);
      const items = page.locator(".shortcuts-5 > a");
      await expect(items).toHaveCount(5);
      const practice = items.nth(4);
      await expect(practice).toHaveAttribute("href", `/${lang}/practice`);
      const tops = await items.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      const rows = [...new Set(tops)];
      if (width < 640) {
        expect(rows).toHaveLength(2);
        expect(tops.filter((y) => y === rows[0])).toHaveLength(2);
      } else {
        expect(rows).toHaveLength(1);
      }
      for (const el of await items.all()) {
        const b = (await el.boundingBox())!;
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width).toBeLessThanOrEqual(width + 0.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(width < 640 ? 0 : 1000);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  test(`layout | ${lang} | /practice hub | 360`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const res = await page.goto(`/${lang}/practice`);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
    const sets = page.locator(".practice-set");
    if ((await sets.count()) === 0) {
      await expect(page.locator("main")).toContainText(/MCQ/);
      return;
    }
    const start = sets.first().getByRole("link");
    await expect(start).toHaveAttribute("href", new RegExp(`^/${lang}/practice/[a-z0-9-]+$`));
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("practice hub | Start opens a listed set when available", async ({ page }) => {
  await page.goto("/ta/practice");

  const set = page.locator(".practice-set").first();
  if ((await set.count()) === 0) {
    await expect(page.locator("main .border-dashed")).toBeVisible();
    return;
  }

  await expect(set).toBeVisible();
  const start = set.getByRole("link");
  const href = await start.getAttribute("href");
  expect(href).toMatch(/^\/ta\/practice\/[a-z0-9-]+$/);
  await start.click();
  await expect(page).toHaveURL(new URL(href!, page.url()).toString());
});
