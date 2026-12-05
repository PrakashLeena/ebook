import { expect, test } from "./fixtures";

// "Open in Library" ownership check (BuyOrOpen → GET /api/me/owned) must stay silent for
// anonymous visitors: always 200, never a console error.
test("owned | anonymous: /api/me/owned is 200 {signedIn:false}", async ({ request }) => {
  const res = await request.get("/api/me/owned");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.json()).toEqual({ signedIn: false, ids: [] });
});

for (const path of ["/en/books", "/ta/books"]) {
  test(`owned | anonymous ${path}: zero console errors, Buy shown`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const owned: number[] = [];
    page.on("response", (r) => {
      if (r.url().endsWith("/api/me/owned")) owned.push(r.status());
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // One shared request when the page lists books (a medium may have none yet).
    const buys = await page.locator("main a[href*='/checkout/']").count();
    expect(owned).toEqual(buys > 0 ? [200] : []);
    expect(errors).toEqual([]);
    await expect(page.locator("main a[href*='/library/']")).toHaveCount(0);
  });
}
