import { expect, test } from "@playwright/test";

/** docs/20 U2: the subject page shows one card per year holding that year's paper + marking scheme. */
const PAGE = "/ta/al/bio-maths/physics";
const RANK = ["full", "part-1", "part-2", "part-3", "marking-scheme", "answers"];

test("physics (ta): one card per year, newest first, each holding only that year's files", async ({ page }) => {
  await page.goto(PAGE);
  const cards = page.locator(".year-card");
  const n = await cards.count();
  expect(n).toBeGreaterThan(0);

  const years = await cards.evaluateAll((els) => els.map((e) => e.querySelector("h3")?.textContent?.trim() ?? ""));
  expect(new Set(years).size).toBe(years.length); // one card per year
  const nums = years.map(Number);
  expect([...nums].sort((a, b) => b - a)).toEqual(nums); // newest first

  const rows = await cards.evaluateAll((els) =>
    els.map((e) => [...e.querySelectorAll("[data-year-row]")].map((r) => ({ year: r.getAttribute("data-year"), part: r.getAttribute("data-part") }))),
  );
  rows.forEach((list, i) => {
    expect(list.length).toBeGreaterThan(0);
    for (const r of list) expect(r.year).toBe(years[i]);
    const ranks = list.map((r) => RANK.indexOf(r.part ?? ""));
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks); // paper parts, then scheme, then answers
  });
  // At least one year pairs a paper with its marking scheme in the same card.
  expect(rows.some((l) => l.some((r) => r.part === "marking-scheme") && l.some((r) => r.part !== "marking-scheme"))).toBe(true);
});

test("each row keeps preview + download actions", async ({ page }) => {
  await page.goto(PAGE);
  const row = page.locator("[data-year-row]").first();
  await expect(row.locator("a[data-download]")).toBeVisible();
  await expect(row.locator('a[href$="#preview"]').first()).toBeVisible();
});

for (const [w, h] of [
  [360, 640],
  [768, 1024],
  [1366, 768],
] as const) {
  test(`no horizontal overflow at ${w}×${h}; rows are compact on phones`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(PAGE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const first = page.locator("[data-year-row]").first();
    const box = await first.boundingBox();
    expect(box).not.toBeNull();
    if (w === 360) {
      const cols = await page.locator(".year-cards").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
      expect(cols).toBe(1);
      const thumb = await first.locator(".year-row__thumb").boundingBox();
      expect(thumb!.width).toBeLessThanOrEqual(48);
    } else if (w >= 1366) {
      const cols = await page.locator(".year-cards").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
      expect(cols).toBeGreaterThanOrEqual(2);
    }
  });
}
