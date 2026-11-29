# e-book — Start Here

This folder contains the complete design for the **e-book** platform, ready for Claude Code.

| File | What it is |
|---|---|
| `../CLAUDE.md` | Rules Claude Code reads automatically every session |
| `PROMPTS.md` | **9 paste-ready prompts — paste one at a time into Claude Code** |
| `01-architecture.md` | Stack, folder structure, `.env.example`, key decisions |
| `02-data-model.md` | MongoDB models + full Tamil/English/Sinhala dictionary + auto-title generator |
| `03-ui-design.md` | Design system & every screen |
| `design/mockup.html` | Open in your browser to see the UI |
| `04-downloads.md` | R2 upload/download, year-range ZIP, package builder |
| `05-payments.md` | PayHere hash, md5sig webhook, orders, entitlements |
| `06-security.md` | Auth, RBAC, Zod, rate limits, Turnstile, headers, audit checklist |
| `07-admin.md` | Admin panel |
| `08-seo.md` | Metadata, hreflang, canonical, sitemap, JSON-LD, keywords |

## Changes from the original master prompt (and why)
1. **Two R2 buckets** (public CDN for free papers, private for paid) — free papers download at full CDN speed; paid files stay locked.
2. **ZIP packages are built once and cached in R2** — avoids server time/size limits; repeat downloads are instant.
3. **Paid files are never inside free ZIPs** — shown separately with a Buy button.
4. **Session cookie `SameSite=Lax` instead of `Strict`** — Strict logs users out when they return from PayHere or open links from WhatsApp. Lax + Origin checks is still secure.
5. **"Uncrackable" isn't technically possible** for any viewable file → we use per-user watermark + 90-second links + download caps + rate limits, which makes leaks traceable.
6. **Shared subjects (ICT, Agriculture, Economics) use one canonical URL** — avoids Google duplicate-content penalties.
7. **Grade 11 term papers live under O/L** (your keyword list includes Grade 11).
8. **GIT added to Common Subjects**; subjects have per-medium availability (e.g. "Tamil" subject only in Tamil medium).
9. **No public accounts.** Students/parents never log in: guest checkout (name, email, mobile) + a private download link by email. Only admins log in (Google / email OTP, `ADMIN_EMAILS` only).
10. **Rate limiting uses MongoDB** (fixed window, TTL-indexed `ratelimits` collection) — shared across serverless instances, no extra service.
11. **Policy pages added** (Terms, Privacy, Refund, Contact) — PayHere requires them for merchant approval.
12. Next.js 16+ uses `proxy.ts` instead of `middleware.ts` — prompts handle both.

## Before launch — you must do
- Get a native Tamil and Sinhala speaker to check the dictionary (`/admin/dictionary` lets you fix terms anytime).
- Review the Terms/Privacy/Refund drafts.
- Switch PayHere from sandbox to live and register the live domain.
