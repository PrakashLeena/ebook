import { expect, test } from "@playwright/test";

/** docs/18 S4 → docs/20 U2: a subject page shows many papers above the fold, as compact year-card rows. */
const PAGE = "/ta/al/bio-maths/physics";

for (const [w, h, min] of [
  [1440, 900, 6],
  [390, 844, 5],
] as const) {
  test(`≥ ${min} paper rows visible at ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(PAGE);
    const rows = page.locator(".year-card [data-year-row]");
    const total = await rows.count();
    expect(total).toBeGreaterThan(0);
    const visible = await rows.evaluateAll((els, vh) => els.filter((e) => e.getBoundingClientRect().bottom <= vh).length, h);
    console.log(`${w}x${h}: ${visible}/${total} rows fully visible`);
    // Fewer papers seeded than the target → every one of them must be above the fold.
    expect(visible).toBeGreaterThanOrEqual(Math.min(min, total));
  });
}
