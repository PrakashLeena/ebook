import { expect, test } from "@playwright/test";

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
    const owned = page.waitForResponse((r) => r.url().endsWith("/api/me/owned"));
    await page.goto(path);
    expect((await owned).status()).toBe(200);
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
    await expect(page.locator("main a[href*='/library/']")).toHaveCount(0);
  });
}
