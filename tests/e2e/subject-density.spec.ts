import { expect, test } from "@playwright/test";

/** docs/18 S4: a subject page shows many papers above the fold. */
const PAGE = "/ta/al/bio-maths/physics";

for (const [w, h, min] of [
  [1440, 900, 12],
  [390, 844, 9],
] as const) {
  test(`≥ ${min} paper cards visible at ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(PAGE);
    const total = await page.locator(".papers-list .paper-card").count();
    expect(total).toBeGreaterThan(0);
    const visible = await page.locator(".papers-list .paper-card").evaluateAll(
      (els, vh) => els.filter((e) => e.getBoundingClientRect().bottom <= vh).length,
      h,
    );
    console.log(`${w}x${h}: ${visible}/${total} fully visible`);
    // Capacity with a full catalogue: columns × card rows that fit above the fold.
    const cap = await page.locator(".papers-list .paper-card").evaluateAll((els, vh) => {
      const boxes = els.map((e) => e.getBoundingClientRect());
      const first = boxes[0]!;
      const grid = els[0]!.closest(".year-groups")!;
      const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
      return { cols, rows: Math.floor((vh - first.top + gap) / (first.height + gap)), top: first.top, h: first.height };
    }, h);
    console.log(`${w}x${h}: capacity ${cap.cols}×${cap.rows} (first card at ${Math.round(cap.top)}px, ${Math.round(cap.h)}px tall)`);
    expect(cap.cols * cap.rows).toBeGreaterThanOrEqual(min);
    // Fewer papers seeded than the target → every one of them must be above the fold.
    expect(visible).toBeGreaterThanOrEqual(Math.min(min, total));
  });
}
