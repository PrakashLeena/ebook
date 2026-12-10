import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

/**
 * Layout guard (docs/11 §3.4): every route × width × language must have
 *  1. no horizontal scroll (document scrollWidth ≤ innerWidth);
 *  2. no text whose box pokes out of its card / block parent (+2px), unless it is deliberately
 *     truncated (text-overflow: ellipsis or -webkit-line-clamp);
 *  3. zero vertical scroll on the primary screens at 360×640.
 * Test titles are parsed by tests/e2e/matrix-reporter.ts into a pass/fail matrix.
 */

const WIDTHS = [320, 360, 390, 768, 1024, 1280, 1440] as const;
const LANGS = ["ta", "si", "en"] as const;
type Lang = (typeof LANGS)[number];

/**
 * Signed-in routes (docs/13 B6): set E2E_STUDENT_COOKIE to a student's session cookie
 * ("name=value", from a test database). Without it these rows are skipped — the suite never
 * creates accounts or sessions itself.
 */
const STUDENT_COOKIE = process.env.E2E_STUDENT_COOKIE;
const signedIn = (path: string) => (STUDENT_COOKIE ? path : null);

const ROUTES: { key: string; path: (lang: Lang) => string | null | Promise<string | null>; auth?: boolean }[] = [
  { key: "/", path: () => "/" },
  { key: "/[lang]", path: (l) => `/${l}` },
  { key: "/[lang]/al", path: (l) => `/${l}/al` },
  { key: "/[lang]/al/bio-maths", path: (l) => `/${l}/al/bio-maths` },
  { key: "/[lang]/al/bio-maths/physics", path: (l) => `/${l}/al/bio-maths/physics` },
  { key: "/[lang]/ol", path: (l) => `/${l}/ol` },
  { key: "/[lang]/grade/7", path: (l) => `/${l}/grade/7` },
  { key: "/[lang]/grade/7/maths", path: (l) => `/${l}/grade/7/maths` },
  { key: "/[lang]/al/past-papers", path: (l) => `/${l}/al/past-papers` },
  { key: "/[lang]/books", path: (l) => `/${l}/books` },
  { key: "book page", path: (l) => discover(l, "book") },
  { key: "paper page", path: (l) => discover(l, "paper") },
  { key: "year hub", path: (l) => discover(l, "yearhub") }, // docs/18 S6
  { key: "/[lang]/terms", path: (l) => `/${l}/terms` },
  { key: "/[lang]/login", path: (l) => `/${l}/login` },
  { key: "/[lang]/search?q=", path: (l) => `/${l}/search?q=physics` },
  { key: "/[lang]/login?mode=signup", path: (l) => `/${l}/login?mode=signup` },
  { key: "elaboration teaser", path: (l) => discover(l, "elaboration") },
  { key: "/[lang]/al/bio-maths/physics/elaborations", path: (l) => signedIn(`/${l}/al/bio-maths/physics/elaborations`), auth: true },
  { key: "/[lang]/elaborations", path: (l) => signedIn(`/${l}/elaborations?type=video`), auth: true },
  { key: "/[lang]/library/saved", path: (l) => signedIn(`/${l}/library/saved`), auth: true },
];

/** Zero-scroll primary screens (CLAUDE.md rule 11), checked at 360×640. */
const ZERO_SCROLL = ["/", "/[lang]", "/[lang]/al", "/[lang]/grade"] as const;

// ── Discovery of one real book / paper URL (data differs between CI seed and production) ──────────
const found = new Map<string, string | null>();
let discoveryPage: Page | undefined;
async function discover(lang: Lang, kind: "book" | "paper" | "elaboration" | "yearhub"): Promise<string | null> {
  const key = `${lang}:${kind}`;
  if (found.has(key)) return found.get(key)!;
  const page = discoveryPage!;
  if (kind === "elaboration" || kind === "yearhub") {
    // Teasers are listed in the sitemap (the section that links them needs sign-in); year hubs
    // exist only where the data has papers of that year, so take the newest one listed.
    const xml = await (await page.request.get(`/sitemap/${lang}-0.xml`)).text();
    const tail = kind === "yearhub" ? String.raw`(?:al|ol)/past-papers/\d{4}|grade/\d+/\d{4}` : `elaboration/[^<?#]+`;
    const m = new RegExp(`https?://[^<]+(/${lang}/(?:${tail}))<`).exec(xml);
    found.set(key, m ? m[1] : null);
    return found.get(key)!;
  }
  const sources =
    kind === "book"
      ? [`/${lang}/books`, ...LANGS.filter((l) => l !== lang).map((l) => `/${l}/books`)]
      : [`/${lang}/al/past-papers`, `/${lang}/al/bio-maths/physics`, `/${lang}/ol/maths`];
  const pattern = kind === "book" ? /^\/(ta|si|en)\/books\/[^/?#]+$/ : /^\/(ta|si|en)\/paper\/[^/?#]+$/;
  let href: string | null = null;
  for (const src of sources) {
    await page.goto(src);
    const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    href = hrefs.find((h) => pattern.test(h)) ?? null;
    if (href) break;
  }
  found.set(key, href);
  return href;
}

// ── Checks (run in the page) ──────────────────────────────────────────────────────────────────────
type Overflow = { text: string; tag: string; by: number; container: string };

async function layoutProblems(page: Page): Promise<{ scrollWidth: number; innerWidth: number; overflows: Overflow[] }> {
  return page.evaluate(() => {
    const TOL = 2;
    const overflows: { text: string; tag: string; by: number; container: string }[] = [];
    const isClipIntentional = (el: Element) => {
      const cs = getComputedStyle(el);
      return cs.textOverflow === "ellipsis" || (cs.webkitLineClamp !== "none" && cs.webkitLineClamp !== "");
    };
    const isHidden = (el: Element) => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return true;
      const r = el.getBoundingClientRect();
      // sr-only (1×1 clipped) and collapsed elements
      return r.width <= 1 || r.height <= 1 || cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)";
    };
    const blockAncestor = (el: Element | null): Element | null => {
      let cur = el;
      while (cur && getComputedStyle(cur).display.startsWith("inline") && !getComputedStyle(cur).display.includes("block") && !getComputedStyle(cur).display.includes("flex") && !getComputedStyle(cur).display.includes("grid")) {
        cur = cur.parentElement;
      }
      return cur;
    };
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).slice(0, 3).join(".")}` : ""}`;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, noscript, svg")) continue;
      // Skip anything inside an element that is hidden or deliberately clipped.
      let skip = false;
      for (let a: Element | null = parent; a && a !== document.body; a = a.parentElement) {
        if (isHidden(a) || isClipIntentional(a)) {
          skip = true;
          break;
        }
      }
      if (skip) continue;
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (rects.length === 0) continue;
      const right = Math.max(...rects.map((r) => r.right));
      const left = Math.min(...rects.map((r) => r.left));
      const containers = [blockAncestor(parent), parent.closest(".card, li, button, label")].filter(
        (c): c is Element => Boolean(c),
      );
      for (const c of containers) {
        const box = c.getBoundingClientRect();
        const by = Math.max(right - (box.right + TOL), box.left - TOL - left);
        if (by > 0) {
          overflows.push({ text: node.nodeValue!.trim().slice(0, 60), tag: describe(parent), by: Math.round(by), container: describe(c) });
          break;
        }
      }
    }
    return { scrollWidth: document.scrollingElement!.scrollWidth, innerWidth: window.innerWidth, overflows: overflows.slice(0, 8) };
  });
}

// ── Matrix ────────────────────────────────────────────────────────────────────────────────────────
test.describe.configure({ mode: "parallel" });

test.beforeAll(async ({ browser }) => {
  discoveryPage = await browser.newPage();
});
test.afterAll(async () => {
  await discoveryPage?.close();
});

for (const lang of LANGS) {
  for (const route of ROUTES) {
    if (route.key === "/" && lang !== "en") continue; // "/" has no language: test once
    const rowLang = route.key === "/" ? "all" : lang;
    for (const width of WIDTHS) {
      test(`layout | ${rowLang} | ${route.key} | ${width}`, async ({ page, context, baseURL }) => {
        const path = await route.path(lang);
        test.skip(path == null, route.auth ? "set E2E_STUDENT_COOKIE to check signed-in pages" : `no ${route.key} found for ${lang}`);
        if (route.auth && STUDENT_COOKIE) {
          const eq = STUDENT_COOKIE.indexOf("=");
          await context.addCookies([{ name: STUDENT_COOKIE.slice(0, eq), value: STUDENT_COOKIE.slice(eq + 1), url: baseURL! }]);
        }
        await page.setViewportSize({ width, height: width < 768 ? 740 : 900 });
        const res = await page.goto(path!, { waitUntil: "load" });
        expect(res?.status(), `${path} status`).toBeLessThan(400);
        await page.evaluate(() => document.fonts.ready);
        const { scrollWidth, innerWidth, overflows } = await layoutProblems(page);
        expect(scrollWidth, `${path} @${width}: horizontal scroll`).toBeLessThanOrEqual(innerWidth);
        expect(overflows, `${path} @${width}: text overflowing its card/parent`).toEqual([]);
      });
    }
  }
}

for (const lang of LANGS) {
  for (const key of ZERO_SCROLL) {
    if (key === "/" && lang !== "en") continue;
    const path = key === "/" ? "/" : key.replace("[lang]", lang);
    test(`zero-scroll | ${key === "/" ? "all" : lang} | ${key} | 360x640`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(path, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const { scrollHeight, innerHeight, scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollHeight: document.scrollingElement!.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.scrollingElement!.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth, `${path}: horizontal scroll`).toBeLessThanOrEqual(innerWidth);
      expect(scrollHeight, `${path}: vertical scroll on a zero-scroll screen`).toBeLessThanOrEqual(innerHeight);
    });
  }
}
