import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Every e2e page starts with the preloader already "seen" in this session (sessionStorage flag),
 * so layout / navigation checks measure the page, not the 3 s intro overlay.
 * Preloader tests opt back in with `test.use({ preloader: true })`.
 */
export const test = base.extend<{ preloader: boolean }>({
  preloader: [false, { option: true }],
  context: async ({ context, preloader }, use) => {
    if (!preloader) {
      await context.addInitScript(() => {
        try {
          sessionStorage.setItem("slb_pl", "1");
        } catch {
          // about:blank and opaque origins have no sessionStorage
        }
      });
    }
    await use(context);
  },
});
