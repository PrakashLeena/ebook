# CLAUDE.md — e-book (Sri Lankan Trilingual Past Papers & Bookstore)

This file is read automatically by Claude Code. It is the **source of truth for rules**.
Detailed specs live in `docs/`. Build in the phase order given in `docs/PROMPTS.md`.

## What we are building
A trilingual (Tamil / English / Sinhala) portal where Sri Lankan students and parents
download free past papers (A/L, O/L, Grades 6–10) and buy paid e-books / special papers via PayHere.
Browsing and free past papers need no account. Students may sign in (email code or Google, docs/10/13/14) for their Library, Saved items and Elaborations; paid items still work with guest checkout and an emailed download link.
80%+ of users are on low-end Android phones on mobile data → **speed and simplicity beat features.**

## Spec index (read the relevant one before each phase)
| File | Covers |
|---|---|
| `docs/01-architecture.md` | Stack, folder structure, env vars, key decisions |
| `docs/02-data-model.md` | Mongoose models, indexes, trilingual dictionary, label generator, seed data |
| `docs/03-ui-design.md` | Design system, every screen, routing, components |
| `docs/design/mockup.html` | Visual reference for the UI — match it |
| `docs/04-downloads.md` | R2 buckets, presigned upload/download, ZIP packages |
| `docs/05-payments.md` | Guest checkout, PayHere notify webhook, emailed download links, entitlements (per order), watermarking |
| `docs/06-security.md` | Admin-only auth, Zod, MongoDB rate limits, Turnstile, headers, audit checklist |
| `docs/07-admin.md` | Admin panel screens and flows |
| `docs/08-seo.md` | Metadata, hreflang, canonical, sitemap, JSON-LD, keyword config |
| `sri_lanka_e_book_master_seo_keywords_trilingual_tanglish_singlish.txt` | Raw keyword source for `src/config/seo.ts` |

## Non-negotiable rules
1. **TypeScript strict.** No `any` without a comment explaining why.
2. **Server Components by default.** Add `"use client"` only for interactivity (tabs, year-range picker, package builder, forms).
3. **Every API route / Server Action validates input with Zod** (`src/lib/validation/*`). Never pass raw `req.body` / `searchParams` into a Mongo query.
4. **Every admin route and admin action re-checks the session role on the server** (`requireAdmin()`: ADMIN role + email in `ADMIN_EMAILS` + fresh), even though the proxy also checks. Never rely on the proxy alone. Student pages and APIs (Library, Saved, Account, Elaborations) check the student session on the server (`requireStudentPage()` / `requireLibraryUser()`); a student session never grants admin access. Free past papers must never require sign-in. The proxy gates only `/admin` and `/api/admin`.
5. **Secrets never reach the client.** Only `NEXT_PUBLIC_*` vars may be read in client code. `MERCHANT_SECRET`, R2 keys, `TURNSTILE_SECRET_KEY`, `AUTH_SECRET` are server-only (import `server-only` in those modules).
6. **Paid files are only in the private R2 bucket** and only ever served through a presigned GET URL (≤120 s) after an entitlement check — keyed by **orderId** and proven by the emailed download token (store only `sha256(token)`, compare constant-time; revoked/refunded → 403).
7. **An order becomes PAID only inside `/api/payhere/notify` after `md5sig`, merchant_id, amount and currency all verify.** Return URLs never unlock anything; the return page may show the link once, only to the browser holding that order's HttpOnly checkout cookie. One audited exception (docs/19 T4): an admin may mark a PENDING/FAILED order paid by hand in `/admin/orders` (requireAdmin, PayHere payment ID + reason required, same transaction + entitlement upsert as notify, `order.mark-paid` audit entry).
8. **No user-typed Sinhala/Tamil required in admin.** Titles are generated from the dictionary (`src/lib/i18n/labels.ts`).
9. **UI language = medium.** `/ta` shows Tamil UI and Tamil-medium resources, `/si` Sinhala, `/en` English.
10. **No accordions / collapsible dropdowns for primary navigation.** Big always-visible cards.
11. **Primary nav screens (`/`, `/[lang]`, `/[lang]/al`, `/[lang]/grade`) fit in `100dvh` with no scroll** on a 360×640 viewport.
12. Mobile-first Tailwind: write base styles for mobile, add `sm:`/`lg:` for bigger screens.
13. Keep the JS bundle small: no heavy UI kits, no moment.js, no lodash. Icons via `lucide-react` (tree-shaken).
14. All user-facing strings come from `src/lib/i18n/ui.ts` (ta/en/si) — no hard-coded English in components.
15. `trusted()` (`src/lib/db/trusted.ts`) is only for operator objects built in our own code from Zod-parsed values. Never wrap raw request input in `trusted()`.
16. After each phase: `npm run lint && npm run typecheck && npm run build` must pass. Then summarise what changed and stop.

## Commands
```bash
npm run dev        # local dev
npm run lint
npm run typecheck  # tsc --noEmit
npm run build
npm run seed       # tsx scripts/seed.ts — loads dictionary, subjects, categories, sources
npm test           # vitest (unit tests for hash/md5sig, label generator, entitlement)
```

## Conventions
- Paths alias `@/*` → `src/*`.
- DB access only through `src/lib/db/*` helpers (connection is cached on `globalThis`).
- Money is stored as **integer cents** (`amountCents`) and formatted to `"1000.00"` only for PayHere.
- Slugs are lowercase kebab-case ASCII; they are stable forever (they are URLs).
- Dates in UTC in DB; display in `Asia/Colombo`.
- Contact email: `info@annek.tech`. Site URL from `NEXT_PUBLIC_SITE_URL`.
- Rate limits live in MongoDB (`ratelimits`, TTL index) via `rateLimit()` — no Redis/Upstash.
- Never commit real values in `.env.example`.
