import { expect, test } from "./fixtures";

/**
 * docs/19 T1 — the profile menu is never cut off: a bottom sheet below 640px, a popover clamped
 * inside the viewport above. Signed-in state is faked by answering /api/me (no real session).
 * Titles follow the matrix reporter's "layout | lang | route | col" shape.
 */
const LONG = {
  signedIn: true,
  profile: { name: "Thirunavukkarasu Pathmanathan Ganeshalingam", email: "thirunavukkarasu.pathmanathan.ganeshalingam@example-school.lk", counts: { owned: 3, saved: 12 } },
  owned: [],
  saved: [],
};

for (const lang of ["ta", "en", "si"] as const) {
  for (const width of [320, 360, 390, 640, 1280] as const) {
    test(`layout | ${lang} | profile menu | ${width}`, async ({ page }) => {
      await page.route("**/api/me**", (route) => route.fulfill({ json: LONG, headers: { "Cache-Control": "no-store" } }));
      await page.setViewportSize({ width, height: width < 640 ? 640 : 800 });
      await page.goto(`/${lang}`);
      await page.evaluate(() => sessionStorage.clear());
      const button = page.locator("button[aria-haspopup='menu']");
      await expect(button).toBeVisible();
      await button.click();
      const menu = page.locator(".profile-menu");
      await expect(menu).toBeVisible();
      await expect(menu).toHaveAttribute("data-layout", width < 640 ? "sheet" : "popover");
      await page.waitForTimeout(250); // sheet slide-in
      const box = (await menu.boundingBox())!;
      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      const vh = await page.evaluate(() => window.innerHeight);
      expect(box.x).toBeGreaterThanOrEqual(width < 640 ? 0 : 8);
      expect(box.x + box.width).toBeLessThanOrEqual(width < 640 ? vw + 0.5 : vw - 8 + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(vh + 0.5);
      if (width < 640) expect(box.width).toBeGreaterThanOrEqual(vw - 1);
      // Every item is reachable.
      for (const item of await menu.getByRole("menuitem").all()) await expect(item).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // Closes: Esc (focus back on the button), and on phones a tap on the backdrop.
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(button).toBeFocused();
      if (width < 640) {
        await button.click();
        await page.mouse.click(vw / 2, 30);
        await expect(menu).toBeHidden();
      }
    });
  }
}
