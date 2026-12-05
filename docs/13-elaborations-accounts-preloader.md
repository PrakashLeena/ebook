# 13 — Logo, Preloader v2, Footer, Free Past Papers + Paid Elaborations, Student Profile & Saved List, Elaboration Content Import

Owner request 05 Dec 2026, reviewed against the repo and live site. Build in **three phases: 13A → 13B → 13C**. Each phase: post a short plan, wait for "go", build, one commit per section, explicit paths only (no `.env*`), gate + layout matrix must pass.

---

## 0. Findings (checked before writing this)

| # | Finding |
|---|---|
| F1 | Login 500 (`MongoTopologyClosedError`) is **fixed** in `c2ada8d`: `/api/health` → `{db:"ok",auth:"ok"}`, `POST /api/auth/sign-in/social` → 200. Google still needs the redirect URI added in Google Console (owner). |
| F2 | Combined logo already exists: `public/brand/sl-book-{240,480,960}.{png,webp}`. |
| F3 | Uploaded folder `elaborations/` (repo root) is **not git-ignored** → 13+ MB of media would be committed. Must be ignored now. Today it holds only `2021/`: |
|    | • `2021 A_L Physics I – MCQ Interactive (Q1–50).html` — 215 KB, self-contained interactive MCQ elaboration (inline CSS/JS, no external requests). |
|    | • `2021 Physics Chalkboard Animation.html` — 137 KB chalkboard "video" (HTML animation synced to audio), loads Google Fonts, `<audio src="2021_AL_Physics_…m4a">`. |
|    | • `2021 Physics Chalkboard Animation (mobile).html` — **identical except one line** (`LAYOUT_DEFAULT = 'portrait'` vs `'auto'`) → redundant; `'auto'` already adapts. |
|    | • `2021_AL_Physics_வினாத்தாள்_பின்னணி_தத்துவங்கள்.m4a` — 13.4 MB, 18 min 15 s, AAC 97 kbps (speech). |
|    | • **No past-paper PDF and no elaboration PDF yet** (owner said they will be included). |
| F4 | The "videos" are **HTML animations + audio**, not MP4 files. Keeping them as HTML+audio is far lighter on mobile data (~9 MB audio after re-encode vs ~150 MB+ for an 18-min MP4). MP4 files, if any are added later, are also supported (§13C). |
| F5 | Any HTML/JS content shown in a browser can be saved by a determined user. Protection = per-user delivery after entitlement check, sandboxed iframe, watermark with the student's name/email, rate limits, 2-device limit — deterrence, not DRM. |

---

## Phase 13A — Logo, Preloader v2, Footer

### A1. Header logo
- Use the **combined logo** (`sl-book-*.webp/png`, illustration + "SL-BOOK" wordmark) at **all widths**; remove the separate "SL Book" HTML text and the mark-only `<picture>` source on mobile.
- Sizes: mobile 40px tall, ≥640px 44px, ≥1024px 48px; `width: auto`; one `<img srcset>` (240w/480w/960w) with correct `sizes`, `alt="SL Book"`.
- Check the wordmark is readable on a 360px phone (letters ≥ ~11px tall). If not, increase mobile height to 44px rather than going back to the split logo.
- Zero-scroll primary screens and layout matrix must still pass.

### A2. Preloader v2
- **Slower:** regenerate with a gentler speed-up — ×3 instead of ×4 (≈ 3.3 s). New hard cap **3.8 s**. Report final duration/size.
- **When it shows (all must be true):**
  1. Landing route is a **home entry page** only: `/` or `/{ta|en|si}` (exact). Never on any inner page — so visitors from Google landing on a paper, subject, elaboration, book, policy page etc. never see it.
  2. **First-ever visit** in this browser: `localStorage["slb_pl_seen"]` not set (set it when shown or skipped). Falls back to session-only if storage throws.
  3. Not reduced-motion (poster only, ≤ 600 ms), not Save-Data / 2g.
- **Background blend:** the visible "box" is the video's own off-white background (≈ `#eeefeb`) on top of a different overlay/page colour. Fix: sample the exact background colour from the processed video's corner pixels at build time (`scripts/optimize-preloader.ts` writes it to `src/config/preloader.ts`), and use it as the **full-viewport overlay background**; canvas gets no border, radius or shadow, and is drawn 2px larger than its box to hide compression edges. Result: one seamless colour from edge to edge, no box. (If any edge is still visible, chroma-key that colour to transparent while drawing to the canvas and use the page paper colour instead.)
- Keep: canvas rendering (page content stays LCP), Skip/tap/Esc, excluded routes, tests. Update tests for the new rules (home only, first-ever visit, deep link → none).

### A3. Footer spacing
- Remove the leftover gap between the links row (Contact · Terms · Privacy · Refund & Return Policy) and the business line below (gap that remained after the address was removed). Consistent 8–12px rhythm; keep ≥ 24px tap targets and no overlap. Check ta/si/en at 360 and 1440.

### A4. Housekeeping (now)
- Add `/elaborations/`, `/content-import/`, `/content-qa/` to `.gitignore`. Confirm nothing under them is tracked.

---

## Phase 13B — Free Past Papers, Paid Elaborations, Student Login UX, Profile, Saved List

### B1. Rules: past papers always free
- Categories that are **always free**: `past-papers`, `model-papers`, `provincial-papers`, `school-papers`, `fwc-papers`, `university-papers`, `term-papers` (incl. marking schemes/answers as parts of a paper).
- Enforce in the Resource Zod schema + Mongoose pre-validate (`isPaid` must be false for these categories) and hide the price/paid controls for them in admin.
- Migration script `npm run migrate:free-papers` (dry-run first): lists resources in those categories that are paid. **Do not just flip them** — show the list; e.g. the sample "2023 A/L Physics MCQ Answers & Explanations (Special)" is really an elaboration and should be **re-categorised** to `elaborations`. Owner decides per item, then run for real (bucket moves as in docs/04 §5).

### B2. New category: Elaborations
- Category `elaborations` — names: en "Elaborations", si "විවරණ", ta "விளக்கங்கள்" (REVIEW); singular "Elaboration" / "විවරණය" / "விளக்கம்". `defaultPaid: true`, `defaultPriceCents` editable in admin.
- Resource gets `format: "pdf" | "html-notes" | "html-video" | "mp4"` (existing items default `"pdf"`), plus `relatedPaperIds: ObjectId[]` (the past paper(s) it explains), `durationSec?`, `questionCount?`.
- Existing `elaboration-books` items migrate into `elaborations` with `format: "pdf"` (they keep the page-image reader), so nothing is lost.
- **Admin:** per-item **Paid / Free** toggle for elaborations (default Paid at creation), price field, and a bulk "Make free / Make paid" action on the resources list filtered by category. Audited.

### B3. Subject page layout
- Each subject page (A/L, O/L, grade) shows **two top-level sections** as tabs: **Past Papers** | **Elaborations** (localized). Other tabs (model, provincial…) stay inside "Past Papers" as sub-filters/chips, so the top level is always just these two.
- Inside **Elaborations**, two sub-tabs: **Elaboration Notes** (interactive HTML, formerly "Elaboration PDFs") | **Elaboration Videos**.
- Past paper rows that have an elaboration show a chip "Elaboration available →" linking to it.
- Elaboration cards: text cover (subject, year, "Elaboration" ribbon, Notes/Video icon, duration or "50 MCQs"), price badge or **Free** badge, lock icon if not accessible, **Save** button (B5).
- URLs: `/[lang]/al/[stream]/[subject]/elaborations` (+ `?type=notes|video`). Keep old tab URLs redirecting (308).

### B4. Elaboration pages & login flow
- Public, indexable teaser page per elaboration: `/[lang]/elaboration/[slug]` — title, year, subject, medium, what's inside (question count / duration), price or Free, related past paper link, and a **"Sign in to open"** / **"Buy"** / **"Open"** button. JSON-LD `LearningResource`. No protected content on this page.
- Viewer (noindex): `/[lang]/library/elaboration/[id]`.
- **Clicking any elaboration while signed out → `/[lang]/login?next=<elaboration>`**, for free ones too.
- Login page gets two tabs: **Sign in** (returning) and **Sign up** (new). Same mechanisms (Google, or email one-time code); explain in one line that first sign-in creates the account. **Sign up** additionally asks: full name (required), medium (preselected from URL), level (A/L / O/L / Grade) + grade/stream (optional) → saved to the profile. After auth → return to `next`.
- Paid + not owned after sign-in → book-style checkout (docs/05); owned or free → viewer.

### B5. Student profile on the right + Saved list
- Header right (all public pages): signed out → "Sign in" button; signed in → avatar (initials) + first name (≥ 640px) → menu: My Library, Saved, Account, Sign out. Implemented as a client island using `/api/me` (200 `{signedIn:false}` for anonymous; no console errors) so pages stay ISR-cacheable.
- On **≥ 1024px**, library, saved, elaboration viewer and subject Elaborations tab show a **right sidebar profile card**: name, email, medium, level, counts (owned, saved), links. Collapses into the header menu below 1024px.
- **Save:** `SavedItem { userId, resourceId, createdAt }` (unique userId+resourceId). `GET /api/saved`, `PUT /api/saved/[resourceId]`, `DELETE /api/saved/[resourceId]` (auth, Zod, rate limit, Origin check, trusted() rules). Save button on every elaboration card and in the viewer; enabled only if the student can access the item (free or owned) — otherwise shows a lock with "Buy to save". Page `/[lang]/library/saved` (grid, remove button, empty state). Mobile app gets the same endpoints later.

### B6. Tests
Free-category enforcement, migration dry-run, paid toggle (single + bulk), login redirect with `next`, sign-up profile fields, `/api/me` anonymous 200, Saved API (auth, ownership, duplicates), layout matrix routes extended with the Elaborations tab, teaser page and saved page.

---

## Phase 13C — Elaboration content import, viewer & folder cleanup

### C1. Source folder (not in git, not deployed)
- Move `website/elaborations/` → **`E:\ebook\content\`** (outside the repo; ask owner before moving). Convention per year:
  ```
  content/<year>/<level>-<subject>-<medium>/
     past-paper/        *.pdf            (published, free)
     elaboration-pdf/   *.pdf            (reference for QA only — NEVER uploaded)
     elaboration-notes/ *.html           (interactive notes, shown to users)
     elaboration-video/ *.html + audio   (chalkboard animation)  or  *.mp4
     manifest.yaml
  ```
- `npm run content:scan -- --year 2021` reads the existing flat folder, proposes the structure above and a draft `manifest.yaml` (subject, medium, level, paper part, related paper, title from `<title>`, price default, free/paid) — **owner confirms the manifest** before import. For 2021 today: subject Physics, medium Tamil, A/L Part I.

### C2. Processing on import (`npm run content:import -- --year 2021 --dry-run`, then real)
- **Past-paper PDFs** → public bucket, free resources (existing pipeline, `%PDF-` check, thumbnails not needed — text covers).
- **Elaboration notes HTML** → private `elab/{resourceId}/{sha8}/index.html`. Validate: no external `<script src>`, no `fetch`/XHR to foreign hosts, no forms posting elsewhere; strip comments; keep inline JS (interactivity).
- **Chalkboard HTML** → private, same rules. Keep **one** file per elaboration (the `LAYOUT_DEFAULT = 'auto'` version). Replace the hard-coded audio `src` with a placeholder `{{AUDIO_URL}}`. Self-host the Google Fonts it uses (Kavivanar, Kalam, Mukta Malar → woff2 subsets in private storage, rewrite `@import`/`<link>` to `{{ASSET_BASE}}`), so the frame needs no third-party hosts.
- **Audio** → re-encode speech to AAC-LC 64 kbps mono 44.1 kHz, `+faststart` (13.4 MB → ≈ 8.8 MB); store `durationSec`.
- **MP4 videos** (if added later) → H.264 720p (≈1.5 Mbps) + 480p (≈0.8 Mbps), AAC 96 kbps, `+faststart`, poster frame.
- Idempotent by sha256; report per file: action, sizes before/after, resource id.

### C3. Serving & viewer (protected)
- `GET /api/elaborations/[id]/frame` → session (cookie or mobile bearer) → access check (free, or entitlement, within device limit) → rate limit → returns the HTML with injected: `{{AUDIO_URL}}`/`{{ASSET_BASE}}` (presigned GET URLs, TTL = duration + 20 min), a watermark overlay script (name · email · date, diagonal, low opacity, re-applied if removed), and right-click/selection/print blocking. Headers: `Content-Security-Policy: sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src <r2-host>; media-src <r2-host>`, `X-Frame-Options: SAMEORIGIN`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`.
- Viewer page renders it in `<iframe sandbox="allow-scripts">` (**no** `allow-same-origin` → the content can never read the site's cookies or call our APIs), full-height, fullscreen button, Save button, related past paper link, right profile sidebar ≥ 1024px.
- Mobile app: same endpoint in a WebView with `FLAG_SECURE` (reader screens).
- Tests: anonymous → 401, not-owned paid → 403, free signed-in → 200, CSP header present, no `allow-same-origin`, placeholders replaced, presigned TTL ≥ duration.

### C4. QA: HTML vs Elaboration PDF
- For every elaboration that has a matching `elaboration-pdf/*.pdf`, compare question by question (question text, options, correct answer, explanation, figures referenced) and write `content-qa/<year>/<file>.md`: ✅ matches / ⚠️ differences with the exact PDF wording and the proposed HTML fix.
- Apply fixes to the HTML **only after owner approval**, then re-import that item. State clearly that automated comparison can miss things — a teacher should spot-check.
- 2021 currently has **no elaboration PDF** → QA for 2021 is skipped and reported as "pending PDF".

### C5. Folder cleanup
- Per year, list files **not referenced** by the confirmed manifest (e.g. `2021 Physics Chalkboard Animation (mobile).html` — duplicate of the `auto` layout version, differs by one line). **Move** them to `content/<year>/_to_delete/` and list them; never hard-delete — the owner deletes after checking.

### C6. Acceptance
2021 Physics (Tamil) appears under A/L → Bio/Maths → Physics → Elaborations: Notes (MCQ interactive, 50 Qs) and Video (chalkboard + audio) — teaser pages indexable, viewer works on 360px and desktop, audio streams and seeks, watermark visible, Save works, paid/free toggle in admin changes access immediately. Gate + layout matrix + new tests pass.

---

## Paste-ready prompts

### 13A
```
Read CLAUDE.md and docs/13-elaborations-accounts-preloader.md §0 and Phase 13A fully. Post a short plan, wait for my "go", then implement A1–A4 (one commit each, explicit paths, no .env*). Report preloader duration/size and the sampled background colour, and screenshots of the header (360/1440) and footer. Gate + layout matrix must pass. Push.
```

### 13B
```
Read CLAUDE.md and docs/13-elaborations-accounts-preloader.md Phase 13B fully (plus docs/02, docs/05, docs/06). Post a plan: schema changes, migrations (run DRY-RUN and show me the list of paid past-paper items and how you'd re-categorise each), new routes/APIs, UI changes. Wait for my "go". Then implement B1–B6, one commit per section, explicit paths. Gate + layout matrix must pass. Push.
```

### 13C
```
Read docs/13-elaborations-accounts-preloader.md Phase 13C fully. First ask me before moving website/elaborations/ to E:\ebook\content\. Then run content:scan for 2021 and show me the draft manifest.yaml — wait for my confirmation. Then content:import --dry-run, show the report, wait for "go", import for real, build the viewer (C3), run C4 (report "pending PDF" if none), do C5 (move to _to_delete, list files). Run C6 checks on production after deploy. Commit code only (no media), explicit paths, push.
```
