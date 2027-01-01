# e-book (Sri Lankan Trilingual Past Papers & Bookstore)

Rules live in `CLAUDE.md`, specs in `docs/`. Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Admin dashboard — Downloads card

The **Downloads** card on `/admin` shows genuine, real-time end-user downloads. Nothing is estimated or back-filled.

**What is recorded.** One `DownloadEvent` document (`src/lib/db/models/DownloadEvent.ts`: `resourceId`, hashed IP, `kind`, `at`) is written the moment a visitor downloads a free public file, plus a `downloadCount` increment on the resource:

| Trigger | Code |
|---|---|
| Download button (redirect path) | `GET /api/download/[id]` |
| Download button (direct CDN link) | `POST /api/download-count` (beacon sent on click) |
| "Download as package" ZIP (one event per file) | `POST /api/package` |

**What is never recorded.** Uploading, replacing, publishing or editing files in the Admin Panel never touches `DownloadEvent` or `downloadCount` (nothing under `src/lib/admin/*` or `src/app/api/admin/*` imports it, except the delete-resource cleanup that removes a deleted file's events). Admin previews and the elaboration→MCQ Practice sync don't count either. Drafts/archived/paid files are never counted.

**How it is shown** (`src/app/admin/(panel)/page.tsx`): totals for the last 7 and 30 days, and a bar per calendar day (Asia/Colombo time) for the last 14 days; days without downloads show `0`. Events are auto-deleted after 180 days (TTL index). Each request is rate-limited per IP, so a single visitor cannot inflate the numbers.

## MCQ Practice

- **Upload / re-upload:** `/admin/mcq` → *Upload a set*, or *Re-upload HTML* on an existing row (replaces that paper's questions, same URL). Accepts standardized static HTML, Interactive HTML (`const Q=[…]`, read in a locked browser sandbox) or JSON. Guide: `docs/MCQ-PRACTICE-GUIDE.md`.
- **From Elaborations:** every A/L / O/L free HTML elaboration (`/admin/elaborations`, Books and Videos tabs) has an **In Practice / Not in Practice** switch.
  - **ON** – the HTML is converted in the admin's browser (animations/widgets removed, only question, options, answer and explanation text kept) and published as an MCQ Practice set (`McqSet.origin = "elaboration"`, `paperId` = the elaboration's id). The first time it converts the file; later toggles just show/hide the stored set.
  - **OFF** – the set is hidden from MCQ Practice (kept as a draft so ON is instant).
  - The ↻ button re-syncs after the elaboration HTML has been replaced. *Add N elaborations to MCQ Practice* syncs every not-yet-synced elaboration on the page in one go.
  - Paid and Grade 6–10 elaborations are not eligible.
