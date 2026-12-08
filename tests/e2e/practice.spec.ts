import { expect, test } from "@playwright/test";

/**
 * docs/18 S5 — MCQ practice.
 * Always: unknown sets 404, subject pages keep working without a practice tab.
 * With PW_PRACTICE_SLUG=<medium>/<slug> (a published set): layout matrix + answers absent from the payload.
 */
const SET = process.env.PW_PRACTICE_SLUG;

test("unknown practice set is a clean 404", async ({ page }) => {
  const res = await page.goto("/ta/practice/no-such-set-2099");
  expect(res?.status()).toBe(404);
});

test("subject page still renders (practice tab only when sets exist)", async ({ page }) => {
  await page.goto("/ta/al/bio-maths/physics");
  await expect(page.locator(".papers-list .paper-card").first()).toBeVisible();
  const tabs = page.locator('nav[aria-label] a[href*="/practice"]');
  console.log(`practice tab links: ${await tabs.count()}`);
});

test.describe("published set", () => {
  test.skip(!SET, "set PW_PRACTICE_SLUG=<medium>/<slug> to run");

  test("first payload carries no answers or explanations", async ({ request }) => {
    const [medium, slug] = SET!.split("/");
    const html = await (await request.get(`/${medium}/practice/${slug}`)).text();
    expect(html).not.toMatch(/"answer"\s*:|"explanation"\s*:|class=\?"ex\?"/);
  });

  for (const [w, h] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ] as const) {
    test(`start + question screen fit at ${w}×${h}`, async ({ page }) => {
      const [medium, slug] = SET!.split("/");
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/${medium}/practice/${slug}`);
      const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(await noHScroll()).toBe(true);
      await page.locator("[data-practice-start]").click();
      await expect(page.locator("[data-practice-clock]")).toBeVisible();
      await expect(page.locator("[data-practice-question]").first()).toBeVisible();
      expect(await noHScroll()).toBe(true);
      await page.screenshot({ path: `test-results/practice-${w}x${h}.png` });
    });
  }
});
