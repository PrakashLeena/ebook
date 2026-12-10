import { expect, ownConsoleErrors, test } from "./fixtures";

/**
 * docs/15 P2 admin layout guard at 390 (phone) and 1280 (desktop): no horizontal overflow, no
 * console errors, the right navigation for the width, and the page opted out of auto-translate
 * (Chrome's translation rewrites text nodes and crashes React on the next update).
 *
 * Signed-in screens need E2E_ADMIN_COOKIE ("name=value" session cookie of an ADMIN from a test
 * database); read-only pages only. Without it those rows are skipped — the suite never signs in.
 * Titles follow the matrix reporter's "layout | lang | route | col" shape (lang = "admin").
 */
const ADMIN_COOKIE = process.env.E2E_ADMIN_COOKIE;
const WIDTHS = [390, 1280] as const;

const PUBLIC = ["/admin/login"];
const SIGNED_IN = [
  "/admin",
  "/admin/resources",
  "/admin/resources/new",
  "/admin/elaborations",
  "/admin/elaborations?tab=videos",
  "/admin/elaborations?tab=pdfs",
  "/admin/orders",
  "/admin/orders?status=PENDING&sort=amount-desc&from=2026-01-01",
  "/admin/users",
  "/admin/settings",
  "/admin/subjects",
  "/admin/categories",
  "/admin/sources",
  "/admin/presets",
  "/admin/dictionary",
  "/admin/audit",
  "/admin/bulk-upload",
];

for (const path of [...PUBLIC, ...SIGNED_IN]) {
  const auth = !PUBLIC.includes(path);
  for (const width of WIDTHS) {
    test(`layout | admin | ${path} | ${width}`, async ({ page, context, baseURL }) => {
      test.skip(auth && !ADMIN_COOKIE, "set E2E_ADMIN_COOKIE to check signed-in admin pages");
      if (auth && ADMIN_COOKIE) {
        const eq = ADMIN_COOKIE.indexOf("=");
        await context.addCookies([{ name: ADMIN_COOKIE.slice(0, eq), value: ADMIN_COOKIE.slice(eq + 1), url: baseURL! }]);
      }
      const errors = ownConsoleErrors(page, new URL(baseURL!).origin);
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      const res = await page.goto(path, { waitUntil: "load" });
      expect(res?.status(), `${path} status`).toBeLessThan(400);
      expect(new URL(page.url()).pathname, "not bounced to login").toBe(path.split("?")[0]);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("html")).toHaveAttribute("translate", "no");
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth, `${path} @${width}: horizontal scroll`).toBeLessThanOrEqual(innerWidth);
      if (auth) {
        const bottomBar = page.locator("nav[aria-label='Admin'].fixed");
        if (width < 768) await expect(bottomBar).toBeVisible();
        else await expect(bottomBar).toBeHidden();
      }
      await page.waitForTimeout(300); // late hydration errors
      expect(errors, `${path} @${width}: console errors`).toEqual([]);
    });
  }
}

test("admin pages answer a signed-out visitor with the login page", async ({ page }) => {
  const res = await page.goto("/admin/resources");
  expect(res?.status()).toBeLessThan(400);
  expect(new URL(page.url()).pathname).toBe("/admin/login");
});
