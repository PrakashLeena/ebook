# docs/20: paper counts, year cards, bulk HTML, MCQ import, shortcuts, admin grouping

Owner request, 11 Dec 2026. There are seven items, U1–U7.

**Run order:** U4 → U5 → U6 → U1 → U2 → U3 → U7. U4 is critical, so it goes first.

## U0. Rules that apply to every item

- **Commits.** One commit per item. Use explicit file paths only. Never use `git add -A` or `git add .`. Never commit, print, cat, echo or diff `.env*` files.
- **Gate.** Before each push, run: `npm run typecheck`, `lint`, `test`, `check:trusted`, `build`, and the e2e layout matrix (360×640, 390×844, 768×1024, 1366×768, 1920×1080, in ta, en and si).
- **Data.**
  - No production data changes without my "go".
  - No samples go into production.
  - Every fix ships with a unit or e2e test that fails before the fix and passes after it.
- **Zero-scroll.** `/` and `/[lang]` must stay zero-scroll at 360×640.

---

## U4. MCQ Practice upload fails on the Interactive MCQ HTML (critical)

### Root cause (already diagnosed, verify it)

`elaborations/2021/2021 A_L Physics I – MCQ Interactive (Q1–50).html` is not the standardized static HTML.

- It has no `<article class="q">` blocks. All 50 questions live in a JavaScript array inside one `<script>`:

  ```js
  const IMG = { f44: 'data:image/png;base64,…', … };   // 16 PNGs
  const Q = [
    { t: 'question text', d: '<svg…>' | nand() | lens('all') | IM('f44'),   // optional diagram (28 of 50)
      o: ['opt1', …, 'opt5'] /* items may be calls like vt('M20…',50) that return SVG */,
      a: 1,              // 0-based index of the right option
      e: 'explanation',
      w: w1 },           // interactive widget function (not needed for practice)
    …
  ];
  ```

- `draftFromHtml()` (`src/lib/mcq/draft.ts`) looks only for `.q` blocks, and the sanitizer drops `<script>`. So the upload fails with *"This is not the standardized MCQ HTML (no `<article class="q">` blocks found)"*.

First, reproduce this error in a unit test using a trimmed copy of the file in `tests/fixtures/mcq/` (3 questions, one with an `IM()` image, one with an SVG `d`, one with SVG options).

### Fix: a third input format, "Interactive MCQ HTML"

`d` and the option items are function calls. They can only be evaluated by running the file's own JavaScript. The server must **never** run uploaded JavaScript: `node:vm` is not a security boundary. So the extraction runs **in the admin's browser, inside a locked sandbox**, and the server re-validates and re-sanitizes the result as it does today.

1. **Detection** (in `McqUploadForm.tsx`). When an HTML file has no `.q` blocks but contains `const Q=[` (or `const Q = [`), treat it as Interactive.
   - Show a label: *"Interactive MCQ HTML detected: questions are extracted in a sandbox."*
2. **Sandbox extraction** (client only):
   - Create a hidden `<iframe sandbox="allow-scripts">`. Do **not** add `allow-same-origin`.
   - Load it through `srcdoc` = the file with a CSP meta tag inserted first in `<head>`:
     `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`
     This blocks all network access.
   - Append an extractor `<script>` at the end of `<body>`. Top-level `const` bindings are visible to a later classic script. The extractor must:
     - read `Q` and `IMG`. At definition time `d` and `o[]` are already evaluated strings, so no calls are needed;
     - `postMessage` plain JSON: `{ title: document.title, questions: Q.map((q, i) => ({ n: i + 1, text: q.t, diagram: typeof q.d === "string" ? q.d : "", options: q.o.map(String), answerIndex: q.a, explanation: q.e ?? "" })) }`.
   - The parent accepts the message only when `event.source === iframe.contentWindow`. Validate the shape with zod. Time out after 5 s, then remove the iframe.
3. **Images.** Replace every `data:image/...` `src` inside text, diagram and options with a short name (`img-1.png` …). Send the bytes in the existing `images` record.
   - Extend the JSON format so `text`, `options` and `explanation` may contain `<img src="img-N.png">` that resolve from `images`. Today only `question.image` resolves.
   - Keep all limits: 3 MB source, 60 images, about 1 MB per image, and the 4.5 MB Vercel body cap. Raise `rich()` maxima only if the real file needs it, and say by how much.
4. **Conversion to the existing JSON format.**
   - `answer = String(answerIndex + 1)`.
   - Option keys are `"1".."5"`.
   - Question HTML = `text` + `diagram`.
   - Widgets (`w`) are dropped, with one info line in the preview: *"Interactive widgets are not used in Practice."*
   - Then call the same `POST /api/admin/mcq` with `format: "json"`. The server parses, sanitizes (SVG allowlist; `<style>` and animations are dropped, which is fine) and stores the images in R2, exactly as today.
5. **Preview before saving.** The existing dry-run preview must show all 50 questions, with their diagrams and option SVGs rendered, and the answer marked. Show any issue lines.
6. **Answers are authoritative only after QA.** The preview shows a banner: *"Check answers against the marking scheme before publishing."* The 2021 Physics answers still need the R3 QA.
7. **Clearer errors.** Any unrecognised HTML now says which formats are accepted:
   - standardized static HTML (`article.q`),
   - Interactive MCQ HTML (`const Q=[…]`),
   - JSON.

   Each message includes a link to the guide below.

### Tests

- Unit tests:
  - converter: index→key, image renaming, widget drop;
  - JSON path with inline images;
  - rejection of a message from a foreign source.
- E2E (admin): upload the fixture → preview shows 3 questions with SVGs → save as Draft → publish → open `/ta/practice/<slug>` → start → answer → submit → score is correct.
- Then run the same flow locally once with the **real 2021 file**. Report the question count, image count, payload size and any warnings. Do not publish to production without my "go".

### Documentation: `docs/MCQ-PRACTICE-GUIDE.md`

Write it in plain English for the owner, not developers. Cover:

1. **What students see.**
   - The hub at `/[lang]/practice`.
   - A set page.
   - Start (2-hour timer; the clock is checked on the server).
   - Answering, submit, auto-submit at time-out.
   - Result and explanations.
   - What is stored (attempts).
   - Sign-in rules.
2. **Admin: adding a set.**
   - Admin → MCQ Practice → Upload a set.
   - The three accepted file types, with a short example of each.
   - Linking the set to its past paper.
   - Duration.
   - Check (dry run) → Draft → Publish.
3. **Managing sets.**
   - Publish / unpublish.
   - Replace a set.
   - Delete (what happens to past attempts).
   - Where images are stored.
4. **Troubleshooting.** List every error message the upload can show, what it means and how to fix it.
5. **Limits.** File size, number of images, number of questions, duration range.
6. **Before publishing.** Check the answers against the marking scheme.

Commit: `fix(mcq): import Interactive MCQ HTML via sandboxed extraction + MCQ Practice guide (docs/20 U4)`

---

## U5. Quick buttons: navigation and mobile layout

Buttons: `src/components/nav/PastPaperShortcuts.tsx`, which contains Elaboration Books, Elaboration Videos and MCQ Practice.

1. **Reproduce first** on phone and desktop, signed in and signed out, in ta, en and si. Record exactly what fails for each button. Candidates:
   - the click target is covered by the absolute "Premium" badge;
   - `?type=video` is lost after `/login?next=` → sign-in → return;
   - prefetch or ISR caching serves the wrong section;
   - the practice hub is empty.

   Fix the root cause.
2. **Expected behaviour:**
   - **Books** → `/[lang]/elaborations?type=notes`; **Videos** → `?type=video`.
   - Signed out: login, then **back to the same URL including `type`**.
   - Signed in: the hub opens with the right filter already selected.
   - **MCQ Practice** → `/[lang]/practice`. If there are no published sets, show a friendly empty state ("Practice sets are coming soon"), not a blank page.
   - The whole button is clickable. The badge must not catch clicks (`pointer-events-none`).
3. **Mobile layout (360–430 px):**
   - Labels never overflow.
   - Allow up to 2 lines, centered (`leading-tight`, `text-balance`, `break-words`), with no ellipsis cutting a Tamil word in half.
   - Icon 14 px, min-height 44 px, equal heights in a row.
   - The Premium badge sits inside the button box, not on the border line.
   - Choose the grid by measuring the longest label in each language (Tamil and Sinhala are the longest). The A/L and O/L row stays as it is; the three quick buttons go on the second row, each 1/3 wide. `/[lang]` must still be zero-scroll at 360×640.
4. **E2E:** for each of the 3 buttons × 3 languages × (360, 390, 1366), check:
   - no horizontal overflow: `scrollWidth <= clientWidth` for every button;
   - the click lands on the expected URL;
   - the login round-trip keeps `type`.

Commit: `fix(nav): quick buttons route correctly (login round-trip keeps type) and fit on phones (docs/20 U5)`

---

## U6. Language page `/`: quick buttons and search bar

The root page `/` (the medium picker, `src/app/(home)/page.tsx`) shows only A/L and O/L (`HomePastPaperShortcuts`).

1. **Add the three quick buttons** with the same look as U5. No medium is in the URL here:
   - If the `ebook_lang` cookie is set, go straight to `/{lang}/elaborations?type=notes|video` or `/{lang}/practice`.
   - Otherwise, use the same inline three-language chooser that A/L and O/L use.
   - The page must stay **static** (no cookies read on the server).
2. **Add the search bar** using the existing global instant search component.
   - With no medium chosen, search all three languages, or default to the cookie's language. Pick whichever the search index already supports and say which.
   - The result links must go to the right `/[lang]/...` pages.
3. **Layout.** Keep zero-scroll at 360×640 and 390×844. The preloader (first-visit only) is unchanged. Desktop: search sits above the shortcuts, max width the same as the shortcut row.
4. **E2E:**
   - fresh visitor (no cookie) → chooser appears;
   - with a cookie → direct navigation;
   - search query → result opens;
   - no overflow at 360.

Commit: `feat(home): quick buttons + search on the language page (docs/20 U6)`

---

## U1. Subject cards count only question papers

A subject showing 15 papers + 15 marking schemes currently reads "30 papers". It should read "15 papers".

- `loadResourceStats()` (`src/lib/db/queries/resources.ts`) counts every published resource. Add `part` to the group, or match `part: { $nin: ["marking-scheme", "answers"] }` only for the paper count.
- Keep `bytes` / `files` for the ZIP builder exactly as they are. Schemes still go into ZIPs.
- The year range (`2015–2026`) stays based on question papers.
- Apply the same rule everywhere a "{n} papers" count appears:
  - `SubjectRow.tsx`
  - `SubjectPapers.tsx` line ~193
  - `YearHub.tsx`
  - the year hubs' SEO text and JSON-LD counts
- If some years have Part 1 and Part 2 as separate files, report it. Decide with me whether to count files or years; default is **files that are not schemes/answers**.
- Bump the cache key (`resource-stats-v2`) so old counts are not served from the cache.
- Unit test: 15 papers + 15 schemes → 15.

Commit: `fix(counts): paper counts exclude marking schemes and answers (docs/20 U1)`

---

## U2. Subject page: one card per year (paper + its marking scheme)

Inside each subject page (Past Papers tab, and other paper categories that have schemes), group the items by **year**, newest first:

```
┌ 2025 ────────────────────────────────┐
│ [thumb]  Past Paper (Part I + II)  ⬇ 👁 │
│ [thumb]  Marking Scheme            ⬇ 👁 │
└──────────────────────────────────────┘
┌ 2024 ───────────────────────────────── …
```

- Order inside a card: full / part-1 / part-2 / part-3, then marking-scheme, then answers. Each row keeps today's actions: Preview overlay (hover pop-forward from docs/19 T3), download, save, ZIP select.
- A year with a paper but no scheme shows just the paper (no empty slot). A scheme with no paper still gets its year card.
- Desktop: a 2–3 column grid of year cards. Phone: one column, compact rows (thumbnail 48 px), with the year as the card heading (`<h3>`) so screen readers can jump by year.
- The ZIP builder and filters keep working. Selecting a year card's checkbox selects all its files.
- SEO: each per-paper page and its JSON-LD stay unchanged.
- E2E: physics (ta) shows one card per year; each card holds the paper + scheme of that same year; no overflow at 360.

Commit: `feat(subject): group each year's paper and marking scheme in one card (docs/20 U2)`

---

## U3. Bulk Upload accepts HTML for Elaborations

`BulkUpload.tsx` filters to PDFs only (line ~91, `accept="application/pdf"` on line ~290). Single upload (`ElaborationForm` / `ElabFileDrop`) already accepts HTML.

- When the category is **Elaborations**:
  - accept `.html`, `.htm`, `.pdf`, and audio (`.m4a`, `.mp3`, `.ogg`);
  - set `accept` to match.
- **File grouping by name.** Year from the name, as today. Files with the same base name form one elaboration:
  - `X.html` = desktop;
  - `X (mobile).html` = mobile variant;
  - `X.m4a` = audio.

  Show the groups in the review table before upload, with a format guess:
  - Chalkboard (HTML + audio) → `html-video`
  - MCQ / notes HTML → `html-notes`
  - PDF → `pdf`

  Each guess can be changed with a dropdown.
- **Upload pipeline.** Use exactly the same server path as the single upload:
  - storage keys `elab/{id}/{sha8}/index.html|mobile.html|audio.<ext>`;
  - HTML validation;
  - the frame's serve-time patches (AUDIO_GUARD, mobile controls) stay at serve time.

  No second code path.
- **Defaults** (same as single upload):
  - status **Draft** (not published);
  - **Paid, Rs 500**;
  - private bucket.
- **Limits.** Show the per-file size limit. Upload files one by one, with per-file progress and retry. A failure in one group does not stop the others.
- **E2E:** bulk-upload a fixture set (1 notes HTML, 1 chalkboard HTML + mobile + small audio, 1 PDF) → three Draft elaborations with the right formats → each one previews in admin.

Commit: `feat(admin): bulk upload accepts HTML (+ mobile variant + audio) for Elaborations (docs/20 U3)`

---

## U7. Admin: uploaded PDFs grouped by subject

Admin → Resources (`ResourceTable.tsx`) shows every PDF in one long list.

- **Filters at the top:** Level, Stream (A/L), Subject, Medium, Category, Year, Status. Keep them in the URL query so the view survives a reload or a shared link. Add search by title.
- **Default view: grouped by Subject.**
  - One collapsible section per subject: heading = subject name + level + count (paper count by the U1 rule, plus the total file count).
  - Sections start collapsed when there are more than 5 subjects.
  - Inside each section, sort by year descending, then part.
- Add a toggle **"Flat list"** for the old view.
- Bulk actions (publish / unpublish / delete) work inside a group ("select all in Physics").
- Pagination or virtualisation keeps the page fast with 1,000+ rows. Query only what is shown, using the existing indexes. If a new index is needed, say so before creating it.
- **Mobile admin:** groups become stacked cards (as in the docs/15 P2 admin mobile layout).
- **E2E:**
  - filter to Physics → only Physics rows;
  - grouped view shows a correct count per subject;
  - bulk publish inside a group affects only that group.

Commit: `feat(admin): resources grouped and filterable by subject (docs/20 U7)`

---

## Final report (after U7)

For each item, report:

- what was wrong (root cause);
- what changed;
- the test names;
- screenshots at 360 and 1366.

For U4, also report the real 2021 file result: questions, images, payload size, warnings.

List anything that needs my action or a "go".
