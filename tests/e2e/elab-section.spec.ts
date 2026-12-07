import { expect, test } from "./fixtures";

/**
 * docs/16 F3 — Notes | Video switch is client-side: no document request, URL follows.
 * Needs E2E_STUDENT_COOKIE ("name=value", a student session on a test DB); skipped otherwise.
 */
const STUDENT_COOKIE = process.env.E2E_STUDENT_COOKIE;

test("elab section | Notes ⇄ Video switches without a server round trip", async ({ page, context, baseURL }) => {
  test.skip(!STUDENT_COOKIE, "needs E2E_STUDENT_COOKIE");
  const [name, ...rest] = STUDENT_COOKIE!.split("=");
  await context.addCookies([{ name, value: rest.join("="), url: baseURL! }]);
  await page.goto("/ta/al/bio-maths/physics/elaborations");
  await page.waitForLoadState("networkidle");

  const documents: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "document" || r.headers()["rsc"]) documents.push(r.url());
  });
  const types = page.getByRole("navigation", { name: /./ }).filter({ has: page.locator('a[href*="type=video"]') });
  const started = Date.now();
  await types.locator('a[href*="type=video"]').click();
  await expect(page).toHaveURL(/type=video/);
  await expect(types.locator('a[href*="type=video"]')).toHaveAttribute("aria-current", "page");
  expect(Date.now() - started).toBeLessThan(1000);
  await types.locator('a:not([href*="type=video"])').first().click();
  await expect(page).not.toHaveURL(/type=video/);
  expect(documents).toEqual([]);
});
