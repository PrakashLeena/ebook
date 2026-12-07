import { expect, ownConsoleErrors, test } from "./fixtures";

// docs/16 N1 — global search placement, lazy index, keyboard.
test("search | index: 200, public cache, small, published only", async ({ request }) => {
  const res = await request.get("/api/search-index?lang=en");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("s-maxage");
  const body = (await res.json()) as { v: number; d: { g: string; u: string }[] };
  expect(body.v).toBe(1);
  expect(body.d.length).toBeGreaterThan(0);
  expect(body.d.every((d) => d.u.startsWith("/en/"))).toBe(true);
  expect((await request.get("/api/search-index?lang=xx")).status()).toBe(400);
});

test("search | desktop: field in the header, index only on focus, Enter → results page", async ({ page, baseURL }) => {
  const errors = ownConsoleErrors(page, new URL(baseURL!).origin);
  await page.setViewportSize({ width: 1280, height: 800 });
  const indexLoads: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/search-index")) indexLoads.push(r.url());
  });
  await page.goto("/en/al");
  await page.waitForLoadState("networkidle");
  expect(indexLoads).toEqual([]);
  const box = page.locator("header").getByRole("combobox");
  await expect(box).toBeVisible();
  await expect(page.locator(".search-strip")).toBeHidden();
  await box.click();
  await box.fill("physics");
  await expect(page.getByRole("listbox")).toBeVisible();
  expect(indexLoads.length).toBe(1);
  await box.press("Enter");
  await expect(page).toHaveURL(/\/en\/search\?q=physics/);
  expect(errors).toEqual([]);
});

test("search | phone: full-width strip under the header, not in the header", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/ta");
  await expect(page.locator("header").getByRole("combobox")).toBeHidden();
  const strip = page.locator(".search-strip").getByRole("combobox");
  await expect(strip).toBeVisible();
  const header = await page.locator("header").boundingBox();
  const field = await page.locator(".search-strip").boundingBox();
  expect(field!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
  await strip.fill("zzzzqqq");
  await strip.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});
