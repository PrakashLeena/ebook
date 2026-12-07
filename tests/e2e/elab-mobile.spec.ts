import { devices } from "@playwright/test";

import { expect, test } from "./fixtures";

/**
 * docs/16 F2 — "Error: Unauthorized" on phones.
 *  - Always: the frame never shows raw JSON; a signed-out phone gets the localized page with a
 *    top-window "Sign in again" link back to the viewer.
 *  - With E2E_STUDENT_COOKIE ("name=value", a fresh student session on a test DB) and
 *    E2E_FREE_ELAB_ID (a published free HTML elaboration): the viewer opens it on iPhone and Pixel
 *    emulation and the frame answers 200 with content (the session cookie rides along).
 */
const STUDENT_COOKIE = process.env.E2E_STUDENT_COOKIE;
const FREE_ID = process.env.E2E_FREE_ELAB_ID;
const ANY_ID = "0123456789abcdef01234567";

for (const name of ["iPhone 13", "Pixel 7"] as const) {
  // Chromium project: keep viewport / UA / touch / scale; the device's browser type can't change per group.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices[name];
  const device = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };
  test.describe(`elab mobile | ${name}`, () => {
    test.use(device);

    test("signed-out frame → localized 401 page, not JSON", async ({ page }) => {
      const res = await page.goto(`/api/elaborations/${ANY_ID}/frame?view=mobile&lang=ta`);
      expect(res?.status()).toBe(401);
      expect(res?.headers()["content-type"]).toContain("text/html");
      expect(res?.headers()["x-elab-reason"]).toBe("no_session");
      const link = page.locator('a[target="_top"]');
      await expect(link).toHaveAttribute("href", `/ta/login?next=${encodeURIComponent(`/ta/library/elaboration/${ANY_ID}`)}`);
      expect(await page.locator("body").innerText()).not.toContain('"error"');
    });

    test("fresh student session opens a free elaboration in the viewer", async ({ page, context, baseURL }) => {
      test.skip(!STUDENT_COOKIE || !FREE_ID, "needs E2E_STUDENT_COOKIE + E2E_FREE_ELAB_ID");
      const [cookieName, ...rest] = STUDENT_COOKIE!.split("=");
      await context.addCookies([{ name: cookieName, value: rest.join("="), url: baseURL! }]);
      const frameStatus = page.waitForResponse((r) => r.url().includes(`/api/elaborations/${FREE_ID}/frame`));
      await page.goto(`/ta/library/elaboration/${FREE_ID}`);
      const res = await frameStatus;
      expect(res.status()).toBe(200);
      expect(res.headers()["x-elab-reason"]).toBeUndefined();
      await expect(page.frameLocator("iframe").locator("body")).not.toContainText("Unauthorized");
    });
  });
}
