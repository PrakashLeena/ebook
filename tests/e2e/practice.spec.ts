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
  await expect(page.locator(".year-card [data-year-row]").first()).toBeVisible();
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
      // A local prod build only trusts the real site origin (rejectCrossSite); on the live site this is same-origin.
      const site = new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!).origin;
      await page.route("**/api/practice/**", async (route) => route.fulfill({ response: await route.fetch({ headers: { ...route.request().headers(), origin: site } }) }));
      const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(await noHScroll()).toBe(true);
      await page.locator("[data-practice-start]").click();
      await expect(page.locator("[data-practice-clock]")).toBeVisible({ timeout: 15_000 }); // first start may cold-connect the DB
      await expect(page.locator("[data-practice-question]").first()).toBeVisible();
      // The question text starts below the sticky timer bar (not hidden under it).
      const barBottom = await page.locator(".practice-bar").evaluate((e) => e.getBoundingClientRect().bottom);
      const qTop = await page.locator("[data-practice-question]").evaluate((e) => e.getBoundingClientRect().top);
      expect(qTop).toBeGreaterThanOrEqual(barBottom);
      expect(await noHScroll()).toBe(true);
      await page.screenshot({ path: `test-results/practice-${w}x${h}.png` });
    });
  }

  test("answer two, submit, server-graded results with review", async ({ page }) => {
    const [medium, slug] = SET!.split("/");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${medium}/practice/${slug}`);
    const site = new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!).origin;
    await page.route("**/api/practice/**", async (route) => route.fulfill({ response: await route.fetch({ headers: { ...route.request().headers(), origin: site } }) }));
    await page.evaluate(() => localStorage.clear());
    await page.locator("[data-practice-start]").click();
    await expect(page.locator("[data-practice-clock]")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("radio").first().click();
    await expect(page.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: /அடுத்தது/ }).click();
    await page.getByRole("radio").nth(1).click();
    await page.getByRole("button", { name: /சமர்ப்பி/ }).first().click();
    await page.locator("[data-practice-confirm]").click();
    const score = page.locator("[data-practice-score]");
    await expect(score).toBeVisible({ timeout: 15_000 });
    await expect(score).toContainText("/50");
    // Review now carries explanations (only after submit).
    expect(await page.locator(".mcq-html").count()).toBeGreaterThan(50);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: "test-results/practice-results-390.png" });
  });
});
