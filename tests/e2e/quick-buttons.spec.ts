import type { Page } from "@playwright/test";

import { addSessionCookie, expect, test } from "./fixtures";

/**
 * docs/20 U5 — the three quick buttons on /[lang] (Elaboration Books, Elaboration Videos, MCQ Practice):
 * every button fits (no overflow, no word cut in half, equal heights, Premium badge inside the box),
 * routes to the right URL, and the sign-in round trip keeps `type`.
 * Signed-in rows need E2E_STUDENT_COOKIE (a STUDENT session from a test database).
 */
const STUDENT = process.env.E2E_STUDENT_COOKIE;
const LANGS = ["ta", "en", "si"] as const;
const WIDTHS = [360, 390, 1366] as const;
const BUTTONS = [
  { key: "books", index: 2, path: (l: string) => `/${l}/elaborations?type=notes`, gated: true },
  { key: "videos", index: 3, path: (l: string) => `/${l}/elaborations?type=video`, gated: true },
  { key: "practice", index: 4, path: (l: string) => `/${l}/practice`, gated: false },
] as const;

const quick = (page: Page) => page.locator("nav.shortcuts-5 a");

for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`quick buttons fit | ${lang} | ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 700 ? 740 : 800 });
      await page.goto(`/${lang}`);
      await page.evaluate(() => document.fonts.ready);
      const m = await quick(page).evaluateAll((els) =>
        els.slice(2).map((a) => {
          const box = a.getBoundingClientRect();
          const label = a.querySelector("[data-shortcut-label]") as HTMLElement | null;
          const badge = a.querySelector("[data-shortcut-badge]") as HTMLElement | null;
          const words = (label?.textContent ?? "").split(/\s+/).filter(Boolean);
          const probe = document.createElement("span");
          if (label) {
            const cs = getComputedStyle(label);
            probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
            document.body.appendChild(probe);
          }
          const widest = Math.max(0, ...words.map((w) => ((probe.textContent = w), probe.getBoundingClientRect().width)));
          probe.remove();
          const lh = label ? parseFloat(getComputedStyle(label).lineHeight) || 16 : 16;
          const br = badge?.getBoundingClientRect();
          return {
            height: box.height,
            overflow: a.scrollWidth - a.clientWidth,
            hasLabel: !!label,
            labelClip: label ? label.scrollWidth - label.clientWidth : 0,
            widestWord: widest,
            labelWidth: label?.clientWidth ?? 0,
            lines: label ? Math.round(label.getBoundingClientRect().height / lh) : 0,
            badgeInside: br ? br.left >= box.left - 0.5 && br.right <= box.right + 0.5 && br.top >= box.top - 0.5 && br.bottom <= box.bottom + 0.5 : null,
            minHeight: box.height >= 44,
          };
        }),
      );
      expect(m.every((b) => b.hasLabel), "labels are marked data-shortcut-label").toBe(true);
      for (const b of m) {
        expect(b.overflow, "button content overflows its box").toBeLessThanOrEqual(0);
        expect(b.labelClip, "label clipped").toBeLessThanOrEqual(0);
        expect(b.widestWord, "a word is wider than the label box (would be cut in half)").toBeLessThanOrEqual(b.labelWidth + 0.5);
        expect(b.lines).toBeLessThanOrEqual(2);
        expect(b.minHeight).toBe(true);
        if (b.badgeInside !== null) expect(b.badgeInside, "Premium badge inside the button box").toBe(true);
      }
      const hs = m.map((b) => b.height);
      expect(Math.max(...hs) - Math.min(...hs), "equal heights").toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  for (const b of BUTTONS) {
    for (const width of WIDTHS) {
      test(`quick button ${b.key} signed out | ${lang} | ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 700 ? 740 : 800 });
        await page.goto(`/${lang}`);
        await quick(page).nth(b.index).click();
        if (b.gated) {
          await expect(page).toHaveURL(new RegExp(`/${lang}/login\\?next=`));
          const next = new URL(page.url()).searchParams.get("next");
          expect(next, "login keeps the exact destination incl. type").toBe(b.path(lang));
          // the sign-in / sign-up tabs carry it forward too
          const tab = await page.locator(`a[href*="mode=signup"][href*="next="]`).first().getAttribute("href");
          expect(decodeURIComponent(tab ?? "")).toContain(b.path(lang));
        } else {
          await expect(page).toHaveURL(new RegExp(`${b.path(lang)}$`));
          await expect(page.locator("main")).not.toBeEmpty();
          expect((await page.locator("main").innerText()).trim().length).toBeGreaterThan(20);
        }
      });
    }
  }
}

test.describe("signed in", () => {
  test.skip(!STUDENT, "set E2E_STUDENT_COOKIE to check the signed-in round trip");
  for (const lang of LANGS) {
    for (const b of BUTTONS.filter((x) => x.gated)) {
      test(`quick button ${b.key} signed in opens the right filter | ${lang}`, async ({ page, context, baseURL }) => {
        await addSessionCookie(context, baseURL!, STUDENT!);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`/${lang}`);
        await quick(page).nth(b.index).click();
        await expect(page).toHaveURL(new RegExp(`/${lang}/elaborations\\?type=${b.key === "videos" ? "video" : "notes"}$`));
        const tabs = page.locator("nav.flex.gap-1\\.5 a[aria-current='page']");
        await expect(tabs).toHaveCount(1);
        // the selected tab is the one asked for (Books' own tab link is the canonical, type-less URL)
        await expect(tabs.first()).toHaveAttribute("href", b.key === "videos" ? new RegExp(`/${lang}/elaborations\\?type=video$`) : new RegExp(`/${lang}/elaborations$`));
      });
    }
  }
  test("the sign-in round trip lands back on the same URL (type kept)", async ({ page, context, baseURL }) => {
    for (const [type, qs] of [["video", "?type=video"], ["notes", "?type=notes"]] as const) {
      await page.goto(`/ta/elaborations${qs}`); // signed out → login with next
      expect(new URL(page.url()).searchParams.get("next")).toBe(`/ta/elaborations${qs}`);
      await addSessionCookie(context, baseURL!, STUDENT!); // "sign in"
      await page.goto(new URL(page.url()).searchParams.get("next")!);
      await expect(page).toHaveURL(new RegExp(`type=${type}$`));
      await context.clearCookies();
    }
  });
});
