# 16 — Audio fix, mobile "Unauthorized", Elaborations/Profile speed, Global search, Home shortcuts

Owner request 07 Dec 2026. Order: **F1 → F2 → F3 → F4 → N1 → N2**, then the rest of docs/15 (P2 admin UX). One commit per item, explicit paths, no `.env*`, gate + layout matrix, push after each.

## 0. State found (07 Dec)
- Live: docs/15 **P1 only** (`65e01f2`, `84bc6e9`: admin Elaborations + frame endpoint + viewer). **P2, P3, P4 not done.**
- Elaboration pages (`…/[subject]/elaborations` ×3 levels) are `force-dynamic`, each request runs `requireLibraryUser()` (session + a `session` collection query for the device limit) + section queries; the Notes/Video switch is `?type=` → a full server round trip every click. Atlas region vs Vercel `sin1` never measured (docs/15 P3.1).

## F1. Audio silent in chalkboard videos — ROOT CAUSE FOUND
The chalkboard HTML (line ~486 of `2021 Physics Chalkboard Animation.html`) does:
```js
actx = new AudioContext(); const src = actx.createMediaElementSource(audio); … src.connect(analyser); analyser.connect(actx.destination);
```
Once an `<audio>` is routed through Web Audio, **all** its sound goes through the graph. Our frame is sandboxed (opaque origin) and the audio is a presigned R2 URL on another origin **without CORS**, so the browser treats it as tainted and outputs **silence** through Web Audio. The animation keeps running on its own clock — exactly the symptom.

**Fix (no change to the uploaded files, no CORS loosening):** in `buildFrameHtml`, inject a tiny script as the **first element inside `<head>`** (before any page script):
```html
<script>(function(){try{var A=window.AudioContext||window.webkitAudioContext;if(A&&A.prototype){A.prototype.createMediaElementSource=function(){throw new Error("disabled")};}}catch(e){}})();</script>
```
The page's own `try/catch` around `setupAnalyser()` then sets `analyser=null` and it falls back to its simulated mouth/level animation, while the `<audio>` element plays normally to the speakers.
- Move the existing protection script stays before `</body>`; only this guard goes first in `<head>`.
- Also: if an uploaded HTML puts `crossorigin` on the `<audio>`/`<source>` tag, strip that attribute at finalize/serve (it would require CORS and break playback).
- Tests: unit (guard injected first in head; `crossorigin` removed from audio tags); Playwright on a local fixture copy of the 2021 file: after clicking Start, `audio.paused === false`, `audio.currentTime` advances, and `audio.muted === false`.
- Verify on production with the real 2021 video on Chrome desktop, Chrome Android and iOS Safari (owner tests phones).

## F2. "Error: Unauthorized" on mobile
Most likely cause, from the code: `requireLibraryUser()` keeps only the **2 newest** sessions of a student and returns **401 "unauthenticated"** for any older session. A phone signed in earlier, then the same account signed in on PC + another browser/incognito (or test sessions), is now the 3rd → every frame request 401 → the iframe shows the raw JSON error.
1. **Diagnose first:** add a reason code to the 401/403 JSON and logs (`no_session`, `device_limit`, `not_owned`, `rate_limited`), list the owner's student account sessions (count, createdAt, userAgent family — no tokens) and report which one the phone has.
2. **Fix behaviour per docs/10 C1:** signing in on a new device must **sign out the oldest session** (delete it at sign-in time via a Better Auth `session.create.after` hook), so an active device is never silently locked out. Keep the request-time check as a safety net.
3. **Never show raw JSON in the frame.** The frame route returns a small styled HTML page (same CSP) for 401/403/404/429 with the localized reason and a button: "Sign in again" (opens `/[lang]/login?next=<viewer>` in the top window via `target="_top"` link — allowed because it's a user click; add `allow-top-navigation-by-user-activation` to the iframe sandbox) / "Buy" / "Try again".
4. Also confirm the frame request carries the session cookie on iOS Safari and Android Chrome (iframe navigation is same-site; cookie is `Secure; SameSite=Lax`). If not, switch the viewer to a short-lived signed frame token: the page (which has the session) requests `POST /api/elaborations/[id]/frame-token` → 60 s single-use token → iframe `src=/api/elaborations/[id]/frame?token=…`.
5. Tests: device-limit rotation (3rd sign-in removes oldest), error page HTML for each reason, mobile emulation (iPhone + Pixel) opens a free elaboration with a fresh student session.

## F3. Elaborations section + Notes/Video tabs are slow (ta/si/en)
1. **Measure** (report before fixing): Atlas region; `Server-Timing` on the section route (auth, device-limit query, section query, render); TTFB on production for `/ta|si|en/al/bio-maths/physics/elaborations` and the tab switch.
2. **Fix:**
   - Load **both** lists (notes + video) in one query and switch tabs **client-side** (no navigation; update the URL with `history.replaceState` so links still work).
   - Split public vs personal data: the section list (titles, years, prices) is the same for everyone → `unstable_cache` / `"use cache"` per subject+medium with tag `elab:<subjectId>:<medium>`; only the per-user bits (owned, saved, progress) come from **one** batched call (see F4).
   - Run auth + data queries in parallel (`Promise.all`); add `.lean()` + projections; index `{categoryId, subjectId, medium, status, format, year}`.
   - `loading.tsx` skeleton for the section; `<Link prefetch>` on the Elaborations tab and on subject cards.
   - Device-limit check: cache the "allowed session ids" for 60 s per user (in-memory per instance) instead of querying on every request.
   - If Atlas isn't in Singapore: give me exact steps to move/create the cluster in AWS ap-southeast-1 and switch `MONGODB_URI` (biggest single win).
3. **Measure again** — before/after TTFB for each language and the tab switch (target: tab switch < 100 ms, section TTFB < 400 ms warm).

## F4. Profile menu / profile buttons slow
1. Measure which requests fire when the profile icon or a profile button is clicked (`/api/me`, `/api/me/owned`, saved, library) and their timings.
2. Fix: **one** endpoint `GET /api/me?include=owned,saved,progress` (200 for anonymous) fetched **once per page** and shared through a small client store (React context) with a 60 s cache; profile menu opens from that data instantly (no fetch on open); menu items are `<Link prefetch>`; account actions use `useTransition` with immediate pressed state and optimistic UI; no full `router.refresh()` after small changes — update the store instead.
3. Before/after numbers in the report.

## N1. Global search (replaces docs/15 P4 placement; everything else in P4 stays)
- Searches **everything published**: A/L, O/L, Grade 6–10 papers (all parts), elaboration books (notes) and elaboration videos (teaser URLs), books, subjects.
- **Desktop (≥ 1024px):** compact search field **inside the header**, **between** the logo + tagline and the profile icon (max-width 360px, grows to 480px on focus).
- **Mobile/tablet (< 1024px):** **not in the header**; a full-width 44px field in the space **directly below the header and above the main category buttons** (A/L, O/L, Grade 6–10) on `/[lang]` and the same strip on inner pages.
- Zero-scroll on `/[lang]` at 360×640 must still pass (with N2 added): the level card images shrink/hide first.
- Index, matching (minisearch, prefix + fuzzy, Tamil/Sinhala/Tanglish/Singlish), grouped results, keyboard, recent searches, `/[lang]/search?q=` noindex — as docs/15 P4. Elaboration results show a lock/price/Free chip and go to the teaser page.

## N2. Home shortcuts for Elaborations
- On `/[lang]` next to the existing **A/L Past Papers | O/L Past Papers** shortcuts add **Elaboration Books** and **Elaboration Videos**.
- Layout: one row of 4 on ≥ 640px; a 2×2 grid on phones. Past-paper shortcuts keep the navy style; elaboration shortcuts use the gold accent with a 📘/▶ icon and a small "Premium" tag; hover lift + icon nudge, press scale .98, focus ring, reduced-motion respected (CSS only, ≤ 200 ms).
- Targets: new hub pages `/[lang]/elaborations?type=notes|video` — all elaborations in that medium grouped by level → subject (newest first), compact elaboration cards, client-side type switch, sign-in gate like the subject section (307 when signed out), `noindex`. Add to the layout matrix.

## Prompt
```
Read CLAUDE.md and docs/16-fixes-audio-mobile-perf-search.md fully (docs/13–15 for background). Do F1 → F2 → F3 → F4 → N1 → N2 in order, one commit each, push after each. For F2, F3, F4 report the diagnosis/measurements before fixing, but don't wait for me unless a fix needs a production data change. After N2, continue with docs/15 P2 (admin mobile + UX). Gate + layout matrix each time, explicit paths, no .env*.
```
