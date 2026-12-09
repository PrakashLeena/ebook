import { expect, test } from "./fixtures";

/**
 * docs/19 T2 — slim ZIP bar (≤ 64px) + builder popover (≤ 420px, clamped; bottom sheet on phones),
 * live "N files · X MB" counter; subject cards ≥ 72px with 17–18px names and 28px icons.
 * Titles follow the matrix reporter's "layout | lang | route | col" shape.
 */
const PAGES = ["al/bio-maths", "ol"] as const;

for (const lang of ["ta", "en", "si"] as const) {
  for (const path of PAGES) {
    for (const width of [360, 768, 1280] as const) {
      test(`layout | ${lang} | /${path} package bar | ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${lang}/${path}`);
        const bar = page.locator(".pkg-bar");
        if ((await bar.count()) === 0) test.skip(true, "no package data on this page");
        const barBox = (await bar.boundingBox())!;
        expect(barBox.height).toBeLessThanOrEqual(64);

        // Subject cards.
        const card = page.locator(".subject-card").first();
        expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(72);
        const nameSize = await card.locator("a > span:nth-child(2) > span").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(nameSize).toBeGreaterThanOrEqual(17);
        expect(nameSize).toBeLessThanOrEqual(18);
        expect((await card.locator("svg").first().boundingBox())!.width).toBeCloseTo(28, 0);

        // Open the builder.
        await bar.getByRole("button").click();
        const pop = page.locator(".pkg-popover");
        await expect(pop).toBeVisible();
        await page.waitForTimeout(250);
        const box = (await pop.boundingBox())!;
        const vw = await page.evaluate(() => document.documentElement.clientWidth);
        const vh = await page.evaluate(() => window.innerHeight);
        expect(box.x).toBeGreaterThanOrEqual(width < 640 ? 0 : 8 - 0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(vw + 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(vh + 0.5);
        if (width >= 640) expect(box.width).toBeLessThanOrEqual(420.5);

        // Subjects in 2 columns.
        const subjects = pop.locator(".pkg-subject");
        if ((await subjects.count()) >= 2) {
          const [a, b] = [(await subjects.nth(0).boundingBox())!, (await subjects.nth(1).boundingBox())!];
          expect(Math.abs(a.y - b.y)).toBeLessThan(2);
        }

        // Live counter: toggling a subject changes the summary text, in the popover and in the bar.
        const count = pop.locator(".pkg-count");
        const before = await count.textContent();
        await subjects.first().click();
        await expect(count).not.toHaveText(before ?? "");
        await expect(bar.locator("[data-pkg-summary]")).toHaveText((await count.textContent()) ?? "");

        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await page.keyboard.press("Escape");
        await expect(pop).toBeHidden();
      });
    }
  }
}
