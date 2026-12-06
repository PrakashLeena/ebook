# 14 — Revision of docs/13 Phases 13B + 13C (owner request 05 Dec 2026, 22:34)

**Read docs/13 first. This file overrides docs/13 where they differ.** Everything in docs/13 13B/13C not changed here still applies.

## 0. Status found before writing this
- Done & live: 13A (`e3e7ea3`…`49e00ee`), login 500 fix (`c2ada8d`).
- **Not done:** the two post-13A fixes (preloader fade timer from first `playing`; ffmpeg-static → optionalDependencies), and all of 13B/13C.
- Why "Elaborations only in English": today the subject page shows a category tab **only if that subject+medium has published resources**; the only elaboration-type item is an English sample book. → Fixed by R1 (section always visible).
- Content folder is `elaborations/2021/` (plural; git-ignored). Files: `2021-Physics.pdf` (past paper, 28 pp), `2021-P6-Scheme-2-46.pdf` (marking scheme, 45 pp), `2021-P6-MCQ-Elaboration.pdf` (elaboration PDF, 7 pp — QA reference only), `2021 A_L Physics I – MCQ Interactive (Q1–50).html` (elaboration notes), `2021 Physics Chalkboard Animation.html` (video, `LAYOUT_DEFAULT='auto'`), `… (mobile).html` (duplicate, differs by one line), `2021_AL_Physics_…m4a` (13.4 MB, 18:15, audio for the video). Medium: **Tamil**.

## R0. Do first — pending fixes (one commit each)
1. Preloader fade timer from the video's first `playing` event; fade at end or playing+3.4 s; if not playing within 1.2 s → poster 600 ms; absolute cap 5 s. e2e test with slow start.
2. `ffmpeg-static`/`ffprobe-static` → `optionalDependencies`; `vercel.json` `installCommand: "npm ci --omit=optional"`; same for CI jobs that don't run media scripts; scripts print a clear message if the binary is missing.

## R1. Elaborations in every subject × every medium (replaces docs/13 B3 visibility rule)
- **Every** subject page (A/L, O/L, Grades) in **ta, si, en** always shows the two top-level sections **Past Papers | Elaborations**, even when empty.
- Empty Elaborations → friendly localized empty state ("Elaborations for this subject are coming soon") — not hidden, not 404.
- Sub-tabs inside Elaborations: **Notes** (interactive HTML) | **Video** (HTML animation + audio, or MP4) — also always visible, each with its own empty state.
- Layout matrix: add the Elaborations section for one subject per level in all 3 languages.

## R2. Sign-in gate on entering the section (replaces docs/13 B4 "on click")
- Opening the **Elaborations section** (tab or its URL `/[lang]/…/[subject]/elaborations`) while signed out → immediately `/[lang]/login?next=<that URL>` with the **Sign in | Sign up** tabs (docs/13 B4). No list is shown to signed-out users. Do it server-side (redirect before render) so nothing flashes.
- Signed in → list of all elaborations for that subject+medium; every card shows the right action: **Buy (Rs. X)** if paid & not owned, **Open** if owned or Free; plus Save (docs/13 B5).
- SEO: the section list is `noindex`; the per-item public **teaser pages** `/[lang]/elaboration/[slug]` from docs/13 B4 stay indexable (they show title, year, what's inside, price, and "Sign in to open"), so Google can still send students in. Sitemap includes teasers, not the section lists.
- Past Papers section stays public and free, no login.

## R3. 2021 Physics elaboration — verify, then publish for preview (replaces docs/13 C1/C2/C4 for 2021)
### R3.1 Verification (before anything is uploaded)
Compare, for **every question 1–50**:
| Source | What to extract |
|---|---|
| `2021-Physics.pdf` (past paper) | question text, options (1)–(5), figures/units |
| `2021-P6-Scheme-2-46.pdf` (marking scheme) | the official correct option for each MCQ |
| `2021-P6-MCQ-Elaboration.pdf` | explanation text and stated answer |
| `MCQ Interactive (Q1–50).html` | question text, options, marked correct answer, explanation |
- Render PDF pages to images where text extraction fails (Tamil/scanned pages) and read them.
- Write `content-qa/2021/physics-mcq.md`: a table Q1…Q50 with ✅ match / ⚠️ difference, quoting the source wording for every difference, and the proposed HTML fix. **The marking scheme is the authority for the correct answer.**
- Also check the chalkboard animation's on-screen text for the questions it covers against the same sources (list questions covered).
- **Stop and show me the report.** Apply fixes to a copy (`content-import/2021/…`) only after my "go"; never edit the original folder. Re-run the comparison after fixing and report it clean.
- Say plainly in the report that it is an automated comparison and list anything you could not verify (unclear scans, figures).

### R3.2 Publish for preview (after my "go")
- Past paper + marking scheme → normal **free** past-paper resources (public bucket) under A/L → Physics → Tamil → 2021 (Part I + marking scheme as parts), via the existing admin pipeline/finalize code.
- Elaboration **Notes** (fixed HTML) and **Video** (chalkboard HTML `auto` version + audio) → **private bucket**, created through the same server code the admin upload uses (R4), category `elaborations`, `relatedPaperIds` → the 2021 Physics paper, **Paid** with the default price (I'll set the real price in admin).
- Audio uploaded **as-is** to the private bucket (no re-encode — ffmpeg isn't available on the server; re-encoding is optional locally, report the size).
- Duplicate `(mobile)` HTML and the elaboration PDF are **not** uploaded; at the end, list unused files (don't move anything in `elaborations/` without asking).

## R4. Admin upload for elaborations → private R2 (replaces the CLI-only import of docs/13 C1/C2)
Admin → Resources → **New Elaboration** form (dependent dropdowns as docs/07): medium, level, stream, subject, year, related past paper (dropdown of that subject/year/medium papers), type **Notes** or **Video**, Paid/Free (default Paid) + price.
- **Notes:** one HTML file.
- **Video:** one HTML file **+** one audio file (`.m4a/.mp3/.aac/.ogg`, ≤ 200 MB), or one `.mp4` (≤ 500 MB). Separate dropzones, both required for the HTML+audio type.
- Upload flow = existing presigned PUT to `ebook-private/uploads/tmp/…` with progress bars (large files: show MB/s and allow retry).
- **Finalize (server):** validate MIME + magic bytes; HTML ≤ 2 MB, UTF-8, must not contain external `<script src>`, `<iframe>`, `<form action>` to other hosts, `fetch`/`XMLHttpRequest` to absolute URLs (reject with a clear message listing the offending lines); automatically replace the `<audio … src="…">` (or `<source src>`) value with `{{AUDIO_URL}}`; read audio duration (parse MP4/M4A `mvhd` atom / MP3 headers in JS — no ffmpeg) → `durationSec`; count MCQs if the notes HTML has a recognizable question structure (optional, else admin types it). Store under `ebook-private/elab/{resourceId}/{sha8}/index.html` and `…/audio.<ext>`.
- Google Fonts: **allow** `https://fonts.googleapis.com` (style-src) and `https://fonts.gstatic.com` (font-src) in the frame CSP instead of self-hosting (keeps admin uploads simple).
- Edit form: replace HTML or audio independently; Paid/Free toggle; price; publish/unpublish. All audited; revalidate the subject + teaser + sitemap tags.
- Serving & viewer exactly as docs/13 C3 (sandboxed iframe without `allow-same-origin`, presigned audio TTL = duration + 20 min, watermark, entitlement check, device limit). Free elaborations still require sign-in (R2).

## R5. UI — compact cards + engaging Elaborations section
### R5.1 Smaller cards (Past Papers and Elaborations, mobile + PC)
- Paper / elaboration cards ~35% smaller than now: text cover aspect 3:4 but max width **112px** on mobile (3 per row at 360–479px, 4 at 480–767), 5–6 per row ≥ 768, up to 8 per row ≥ 1440 within the 1536px container.
- Cover text sizes scale with the card (container-query units), subject still wraps inside, year prominent.
- Under the cover: one line meta (Part / size or duration) + one action (download icon, Buy price chip, or Open). Title on hover/long-press via `title`.
- A **list view toggle** (grid ⇄ compact rows) for Past Papers, remembered in localStorage.
- Layout matrix must stay green (no overflow at 320).

### R5.2 Elaborations section (main paid feature)
- Section header: subject + medium, count, and two pill sub-tabs **Notes | Video** with icons; year filter chips (newest first).
- Elaboration card: compact cover with a **Notes** (📝 "50 MCQs") or **Video** (▶ "18 min") badge, Free/Price chip, lock overlay if not owned, Save heart. Hover/focus: lift + shows "Preview" (teaser) and primary action.
- "Recommended" row on top: elaborations linked to the newest past papers.
- Owned items get a green "Owned" ribbon; continue-watching/progress bar for videos (store `lastPositionSec` per user per item).
- Viewer: full-height sandboxed frame, top bar (back, title, Save, fullscreen), right profile card ≥ 1024px (docs/13 B5), "Related past paper →" link, next/previous elaboration in the same subject.
- Micro-interactions: CSS only (no framer-motion), ≤ 200 ms, reduced-motion respected.

## R6. Order & prompts
Order: **R0 → (docs/13 B1, B2, B5 + R1, R2, R5) → R4 → R3**. Commit per section, explicit paths, gate + layout matrix after each, push.

### Prompt A (now)
```
Read CLAUDE.md, docs/13-elaborations-accounts-preloader.md and docs/14-elaborations-revision.md (14 overrides 13). Do R0 now (two commits, push). Then post ONE plan covering docs/13 B1, B2, B5 with docs/14 R1, R2, R4, R5 — schema changes, migrations (run the free-papers DRY-RUN and show me the list + how you'd re-categorise each item), routes/APIs, admin form, UI. Wait for my "go".
```

### Prompt B (after the build above is live)
```
Do docs/14 R3.1 for elaborations/2021 and stop with content-qa/2021/physics-mcq.md. Don't upload anything yet.
```
