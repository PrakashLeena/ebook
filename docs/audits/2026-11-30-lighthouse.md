# Website Lighthouse Audit & Optimization Report

> Historical audit report. For current implementation decisions, follow `docs/10-ui-library-accounts-mobile.md` §0.
> In particular, do **not** apply this report's recommendations to change COOP to `same-origin` or enable nonce-based
> CSP; the project retains `same-origin-allow-popups` for PayHere and avoids nonces to preserve static/ISR rendering.

**Target URL:** `https://ebook-nn8mgibto-a-g-prakash-leenas-projects.vercel.app/en`
**Audit Date:** November 30, 2026 (1:37 PM GMT+5:30)
**Test Environment:** Emulated Moto G Power | Slow 4G Throttling | Lighthouse 13.5.0 (Chromium 158.0.0.0)

---

## 1. Executive Summary

The audited scores (**Performance: 40, Accessibility: 91, Best Practices: 100, SEO: 69**) do **not** reflect the true production quality of the website. The audit was heavily skewed by active Chrome browser extensions (primarily Sider AI and React DevTools) and the use of a Vercel preview URL.

The underlying application is lightweight (**324 KiB** total network payload, **119 DOM elements**, **0 CLS**). Once re-tested in a clean Incognito environment and deployed to a production domain, addressing the 4 real code-level issues identified below will bring all categories into the **90–100** range.

| Category | Reported Score | Primary Cause of Deductions | Projected Score (Clean Env + Fixes) |
| :--- | :---: | :--- | :---: |
| **Performance** | 40 | Chrome extensions (5.47s CPU) + LCP lazy-loading + 1st-party JS | 90 – 100 |
| **Accessibility** | 91 | Sider AI injected DOM elements (0 actual site issues) | 100 |
| **Best Practices** | 100 | None (Security header hardening recommended) | 100 |
| **SEO** | 69 | Vercel preview `x-robots-tag: noindex` header | 100 |
| **Agentic Browsing** | 1/2 | Sider AI injected DOM elements | 2/2 |

---

## 2. Core Web Vitals & Performance Metrics

| Metric | Value | Status | Key Observation |
| :--- | :---: | :---: | :--- |
| **First Contentful Paint (FCP)** | 2.3 s | Needs Improvement | Delayed by 150 ms render-blocking CSS and extension overhead. |
| **Largest Contentful Paint (LCP)** | 6.6 s | Poor | 1,580 ms resource load delay caused by `loading="lazy"` on hero/card image. |
| **Total Blocking Time (TBT)** | 5,350 ms | Poor | Over 5,200 ms caused by Sider AI; ~1,916 ms from 1st-party JS long tasks. |
| **Cumulative Layout Shift (CLS)** | 0 | Good | Explicit image dimensions and stable layout; zero shift detected. |
| **Speed Index (SI)** | 5.3 s | Needs Improvement | Impacted by main-thread contention during initial load. |
| **Time to First Byte (TTFB)** | 90 ms | Good | Fast server response with text compression enabled. |

---

## 3. Environment & False-Positive Findings (No Code Fix Needed)

These issues originated from the local testing environment rather than the website codebase:

* **Sider AI Chrome Extension (`difoiogjjojoaoomphldepapgpbgkhkb`):**
  * Consumed **5,469 ms** of total CPU time and injected **2,787 KiB** of unused JavaScript.
  * Triggered **5,249 ms** of long main-thread tasks (including a single 3,930 ms blocking task).
  * Caused **all** Accessibility and Agentic Browsing failures (`div.chat-gpt-quick-query-viewport` missing button label and `tabindex="1"`).
* **React DevTools Extension (`fmkadmapgofadopljbjfkapdkoienihi`):**
  * Added 82 ms CPU time, a 199 ms long task (`proxy.js`), and missing source map warnings.
* **Vercel Preview Deployment (`x-robots-tag: noindex`):**
  * Vercel automatically blocks search indexing on preview URLs (`*.vercel.app`), which directly caused the SEO score to drop from 100 to 69.

---

## 4. Actionable Technical Issues & Remediation Plan

### High Priority (Performance)

#### 1. Fix LCP Image Discovery & Lazy Loading
* **Finding:** The LCP element (`img` for `/images/levels/ol-547.webp`) uses `loading="lazy"` and lacks `fetchpriority="high"`, resulting in a **1,580 ms Resource Load Delay**.
* **Action:**
  * Remove `loading="lazy"` from all above-the-fold level card images (`ol`, `al`, `grade`).
  * Add `loading="eager"` and `fetchPriority="high"` (or the `priority` prop if using Next.js `<Image>`).

#### 2. Reduce First-Party JavaScript Execution & Long Tasks
* **Finding:** Excluding extensions, 1st-party scripts consumed **3,122 ms** of CPU time, with long tasks of **1,203 ms** (`/en`) and **309 ms** (`turbopack` chunk).
* **Action:**
  * Convert non-interactive components on `/en` from Client Components (`"use client"`) to React Server Components.
  * Lazy-load below-the-fold or modal/interactive components using `next/dynamic`.
  * Audit initial `useEffect` hooks to ensure no heavy computation runs during hydration.

---

### Medium Priority (Bundle & Rendering Optimization)

#### 3. Eliminate Legacy JavaScript Polyfills
* **Finding:** `chunks/2vq4-uce4mst6.js` includes **13.7 KiB** of unnecessary polyfills (`Array.prototype.at`, `flat`, `flatMap`, `Object.fromEntries`, `Object.hasOwn`, `trimStart`, `trimEnd`).
* **Action:** Add a modern `browserslist` target in `package.json` so SWC/Next.js outputs modern ES syntax without legacy polyfills:

```json
"browserslist": [
  "last 2 Chrome versions",
  "last 2 Safari versions",
  "last 2 Firefox versions",
  "last 2 Edge versions",
  "not dead"
]
```

#### 4. Optimize Render-Blocking CSS
* **Finding:** `chunks/0lubk94fqltsb.css` (9.5 KiB) blocks rendering for **150 ms**.
* **Action:** Because the file is small, this is low impact, but you can test `experimental: { inlineCss: true }` in `next.config` to eliminate the blocking network round-trip.

---

### Low Priority (Security & Production Readiness)

#### 5. Harden HTTP Security Headers
* **Finding:** CSP currently allows `'unsafe-inline'` and host allowlists in `script-src`. Missing Trusted Types, HSTS, COOP, and clickjacking protection headers.
* **Action:** Configure the following response headers in `next.config` or `middleware.ts`:
  * `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`)
  * `Cross-Origin-Opener-Policy: same-origin`
  * `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  * Migrate CSP `script-src` from `'unsafe-inline'` to a **nonce-based CSP** where feasible.

#### 6. Production SEO & Structured Data Verification
* **Finding:** All 9 automated on-page SEO checks (title, meta description, canonical, hreflang, robots.txt, alt tags) passed.
* **Action:**
  * Verify that `x-robots-tag: noindex` is absent once deployed to the custom production domain.
  * Validate JSON-LD / Structured Data manually using Google's Rich Results Test.

---

## 5. Verification Checklist

- [ ] Remove `loading="lazy"` and add `fetchPriority="high"` / `priority` on LCP images
- [ ] Audit `/en` for unnecessary `"use client"` directives and heavy hydration tasks
- [ ] Add modern `browserslist` configuration to `package.json`
- [ ] Configure security headers (`X-Frame-Options`, `COOP`, `HSTS`, nonce-based CSP)
- [ ] Verify `noindex` header is removed on the production domain
- [ ] Re-run Lighthouse in a **Chrome Incognito window** (all extensions disabled) or via [PageSpeed Insights](https://pagespeed.web.dev/)