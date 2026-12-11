import { type BrowserContext, type Page, test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Console errors caused by our own origin. Third-party failures are left out: from CI runners
 * PayHere's banner host answers some requests with CORP same-origin (ERR_BLOCKED_BY_RESPONSE),
 * which says nothing about our page.
 */
export function ownConsoleErrors(page: Page, origin: string): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    const url = m.location().url;
    if (m.type() === "error" && (!url || url.startsWith(origin))) errors.push(`${m.text()} (${url || "inline"})`);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/**
 * Every e2e page starts with the preloader already "seen" in this browser (localStorage flag),
 * so layout / navigation checks measure the page, not the 3 s intro overlay.
 * Preloader tests opt back in with `test.use({ preloader: true })`.
 */
export const test = base.extend<{ preloader: boolean }>({
  preloader: [false, { option: true }],
  // (Playwright's `use` callback is named `provide`: eslint's rules-of-hooks flags `use(…)`.)
  context: async ({ context, preloader }, provide) => {
    if (!preloader) {
      await context.addInitScript(() => {
        try {
          localStorage.setItem("slb_pl_seen", "1");
        } catch {
          // about:blank and opaque origins have no localStorage
        }
      });
    }
    await provide(context);
  },
});

/**
 * Adds a "name=value" session cookie to the context. A production build names it `__Secure-…`,
 * which browsers only accept as Secure (127.0.0.1 counts as a secure context).
 */
export async function addSessionCookie(context: BrowserContext, baseURL: string, raw: string): Promise<void> {
  const eq = raw.indexOf("=");
  const name = raw.slice(0, eq);
  const value = raw.slice(eq + 1);
  if (name.startsWith("__Secure-")) await context.addCookies([{ name, value, domain: new URL(baseURL).hostname, path: "/", secure: true }]);
  else await context.addCookies([{ name, value, url: baseURL }]);
}
