import { expect, ownConsoleErrors, test } from "./fixtures";

// "Open in Library" ownership check (BuyOrOpen → the shared me-store, docs/16 F4) must stay
// silent for anonymous visitors: always 200, never a console error, ONE /api/me per page.
// /api/me/owned stays for the mobile app.
test("owned | anonymous: /api/me/owned is 200 {signedIn:false}", async ({ request }) => {
  const res = await request.get("/api/me/owned");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.json()).toEqual({ signedIn: false, ids: [] });
});

for (const path of ["/en/books", "/ta/books"]) {
  test(`owned | anonymous ${path}: zero console errors, Buy shown`, async ({ page, baseURL }) => {
    const errors = ownConsoleErrors(page, new URL(baseURL!).origin);
    const me: number[] = [];
    page.on("response", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/me")) me.push(r.status());
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // Header menu + every Buy/Open button share one request (docs/16 F4).
    expect(me).toEqual([200]);
    expect(errors).toEqual([]);
    await expect(page.locator("main a[href*='/library/']")).toHaveCount(0);
  });
}

// Header profile island (docs/13 B5): GET /api/me is 200 {signedIn:false} and the header shows
// "Sign in" with zero console errors.
test("me | anonymous: /api/me is 200 {signedIn:false}", async ({ request }) => {
  const res = await request.get("/api/me?include=owned,saved,progress");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.json()).toEqual({ signedIn: false });
});

test("me | anonymous header: Sign in link with next, zero console errors", async ({ page, baseURL }) => {
  const errors = ownConsoleErrors(page, new URL(baseURL!).origin);
  await page.goto("/en/al/bio-maths");
  const signIn = page.locator("header a[href^='/en/login?next=']");
  await expect(signIn).toHaveCount(1);
  expect(await signIn.getAttribute("href")).toBe(`/en/login?next=${encodeURIComponent("/en/al/bio-maths")}`);
  expect(errors).toEqual([]);
});

test("saved | anonymous: page goes to sign-in, API is 401", async ({ page, request }) => {
  await page.goto("/ta/library/saved");
  expect(new URL(page.url()).pathname).toBe("/ta/login");
  expect((await request.get("/api/saved")).status()).toBe(401);
});
