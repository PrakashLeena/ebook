# 06 — Security

## 1. Authentication (Better Auth) — admins only
- **Public users never log in.** There is no public login, account or "My purchases" page. Buyers are guests (docs/05-payments.md).
- The only login is **`/admin/login`** (English). Providers: **Google OAuth** + **Email OTP** (6 digits, 10-min expiry, max 5 attempts). No passwords.
- **Allow-list: `ADMIN_EMAILS`** (comma list, lowercased). Enforced in three places:
  1. `POST /api/auth/email-otp/send-verification-otp` before-hook → `decideOtpSend()` (`src/lib/auth/admin-gate.ts`): Turnstile ("login") → rate limits (10/h per IP, 3/15 min per email+IP) → allow-list. A non-admin email gets **exactly the same `200 {"success":true}`** as an admin, but **no OTP is created or sent**. The UI says "If {email} is an admin address, a code is on its way".
  2. `databaseHooks.user.create.before` → only allow-listed emails can get an account (blocks Google sign-up for everyone else); they are created with `role: "ADMIN"`.
  3. `databaseHooks.session.create.before` → no session for banned users or emails no longer in `ADMIN_EMAILS`.
- Session cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, 30-day rolling. (Not `Strict` — breaks the redirect back from Google.) CSRF is covered by Lax + Origin check below.
- Admin session must be fresh (< 12 h since login) — else re-auth at `/admin/login?reauth=1`.
- Helpers (`src/lib/auth/session.ts`, `server-only`):
  ```ts
  getSession(): Promise<Session | null>
  requireAdmin(): Promise<User>   // 401 unless logged in + fresh; 403 unless role === "ADMIN" && email ∈ ADMIN_EMAILS && !banned
  requireAdminPage(next)          // pages: redirect to /admin/login?next= or render 403
  ```
  Every Server Action / route handler under admin calls `requireAdmin()` as its **first line**.

## 2. Proxy (`src/proxy.ts`)
- Gates **only `/admin/*` and `/api/admin/*`** (`/admin/login` passes through). Public pages — including checkout, return, download and resend-link — are never gated.
- Cheap check: session cookie present → else redirect to `/admin/login?next=<admin path>` (pages) or 401 JSON (api). `next` must be an `/admin…` path (`safeAdminNext`).
- Role is NOT trusted here (cookie only) — the real check is `requireAdmin()` on the server. Defence in depth.
- Also: unknown first segments → branded 404; `X-Robots-Tag: noindex` on `/admin`.

## 3. Input validation (Zod everywhere)
- `src/lib/validation/*.schema.ts`. Parse `params`, `searchParams`, JSON body and `formData`.
- ObjectIds: `z.string().regex(/^[a-f\d]{24}$/i)`. Slugs: `/^[a-z0-9-]{1,80}$/`. Years `int 1990–2100`. Order ids `/^EB-[A-Za-z0-9_-]{16}$/`. Tokens `/^[A-Za-z0-9_-]{43}$/`.
- Buyer: names 1–50 letters (any script) / space / `.'-`; email ≤ 200, lowercased; phone `+?\d{9,15}` after stripping spaces/dashes.
- `z.object(...).strict()` — unknown keys rejected (blocks `role`, `isPaid`, `price` injection).
- Never spread request objects into Mongo queries/updates; build queries from parsed fields only. `mongoose.set("sanitizeFilter", true)` and `strictQuery: true` globally; our own operators use `trusted()`.
- Output: React escapes by default. Never use `dangerouslySetInnerHTML` except for JSON-LD (serialize with `JSON.stringify` and replace `<` with `<`).

## 4. CSRF / Origin
For every state-changing route except `/api/payhere/notify` and `/api/auth/*`: require `Origin` header === `NEXT_PUBLIC_SITE_URL` (or `AUTH_URL`) origin (`src/lib/security/origin.ts`). This includes `/api/checkout`, `/api/resend-link` and the download form `POST /api/orders/[orderId]/download`.

## 5. Rate limiting (`src/lib/security/ratelimit.ts`) — MongoDB fixed window, no Redis
- Collection **`ratelimits`**: `{ _id: "<rule>:<i>:<identifier>:<windowStart>", count, expiresAt }` with a **TTL index** `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` (created once per process). One atomic `findOneAndUpdate({_id}, {$inc:{count:1}, $setOnInsert:{expiresAt: windowEnd}}, {upsert:true, returnDocument:"after"})` per window; an E11000 race on the first hit is retried once. Blocked when `count > limit`; `Retry-After` = seconds to window end.
- Shared across serverless instances because it lives in the database. Mongo's TTL monitor deletes old counters (runs ~every 60 s; the `_id` includes the window start, so a late delete never extends a window).

| Rule | Key | Limit |
|---|---|---|
| `downloadFree` | IP | 30/min, 300/day |
| `downloadPaid` | IP (+ per-order cap 5) | 10/min, 60/day |
| `package` | IP | 5 / 10 min, 30/day |
| `checkout` | IP | 10 / 10 min, 30/day |
| `orderStatus` (return-page poll) | IP | 60/min |
| `resendLink` | email + IP | 3 / hour |
| `resendLinkIp` | IP | 10 / day |
| `otpSend` (admin login) | email + IP | 3 / 15 min |
| `otpSendIp` (admin login) | IP | 10 / hour |
| `otpVerify` | email | 5 / 15 min |
| `contact` | IP | 3 / hour |
| `adminApi` | admin id | 120 / min |
| `notify` (webhook) | IP | 60 / min |

IP = first value of `x-forwarded-for` set by Vercel; identifiers are **hashed** (`sha256(ip + AUTH_SECRET)`, `sha256(email)`), never raw IPs/emails in DB.
Return 429 with `Retry-After` and a localized friendly message.

## 6. Turnstile (`src/lib/security/turnstile.ts`)
Server POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response`, `remoteip`; check `success`, `hostname`, and `action` (`login`, `checkout`, `contact`, `package`, `resend`). Tokens are single-use. Widget mode: "Managed".
Used on: admin OTP send, checkout, resend-link, contact, ZIP package. **Not** on single free downloads (rate limits cover it).

## 7. Security headers (`next.config.mjs`)
```js
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.payhere.lk https://sandbox.payhere.lk",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://files.EXAMPLE",      // R2 public domain
  "font-src 'self'",
  "connect-src 'self' https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com https://www.payhere.lk https://sandbox.payhere.lk",
  // the paid-download form POST answers 303 → presigned R2 URL; form-action also governs redirects
  "form-action 'self' https://www.payhere.lk https://sandbox.payhere.lk https://*.r2.cloudflarestorage.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");
headers: [{ source: "/(.*)", headers: [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },   // the download page sets no-referrer
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://www.payhere.lk\")" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },   // PayHere popup SDK
]}]
poweredByHeader: false
```
Build the R2 domain from env. If moving to nonce-based CSP later, drop `'unsafe-inline'` from script-src.

## 8. Secrets & config
- `import "server-only"` in `r2/client.ts`, `payhere/*`, `security/turnstile.ts`, `auth/*`, `db/*`, `payments/*` (except the pure `tokens.ts` / `access.ts`, which hold no secrets).
- Validate env with Zod (`src/lib/env.ts`); production fails fast at startup if a required var is missing (`PRODUCTION_REQUIRED`).
- `.env*` in `.gitignore`; only `.env.example` committed — **with empty values, never real keys**. No secrets in client bundles (verify with `grep -r "MERCHANT_SECRET\|R2_SECRET" .next/static` → must be empty).

### 8.1 Guest-purchase secrets
| Secret | Where the plaintext lives | Stored as |
|---|---|---|
| Download token (32 B) | the buyer's email (+ the one return-page reveal) | `Order.downloadTokenHash` = sha256 |
| Checkout nonce (32 B) | HttpOnly cookie on the buyer's browser (2 h) | `Order.checkoutNonceHash` = sha256 |
| Return-page copy of the token | nowhere — AES-256-GCM sealed (`AUTH_SECRET`-derived key, AAD = orderId) | `Order.returnLinkSealed`, `$unset` on first reveal / refund / revoke / rotation |
All comparisons hash the presented value and use `timingSafeEqual` on the fixed 32-byte digests. Tokens are never logged.

## 9. IDOR rules
- No public user ids exist. Ownership is proven by **possession**: the download token (link) or the checkout cookie (return page). Both are 256-bit and compared in constant time.
- Order status / return data → 404 without the matching checkout cookie. Download page / route → 403 for anything but a valid token on a PAID, non-revoked order.
- Public order IDs are random (nanoid 16), not sequential; Mongo `_id` never needed in public URLs for orders.
- Drafts/archived resources → 404 for non-admins on every route (pages and API).

## 10. Logging & audit
- `AuditLog` for: admin login, create/update/publish/delete resource, price change, paid toggle, role change, order paid / refund / revoke / grant / resend-link (admin and buyer-initiated), chargeback, dictionary edit.
- Structured server logs (no PII beyond order id, no tokens, no full card data — PayHere only sends masked).

## 11. Pre-launch audit checklist (Phase 8)
- [ ] `npm audit --omit=dev` → 0 high/critical
- [ ] OWASP Top 10 walk-through (A01 access control: try every admin API as anon / non-admin → 401/403; A03 injection: send `{"$gt":""}` in every field → 400)
- [ ] Admin login with a non-admin email → same "code sent" answer, **no email arrives**, no `verification` row created; Google sign-in with a non-admin account → "This account cannot log in here"
- [ ] Paid download: wrong/old token → 403; refunded / revoked order → 403; after 5 downloads → 429; `GET /api/download/<paid id>` → 403
- [ ] Return URL opened on another device / private window → only "check your email"; on the paying browser → link shown once
- [ ] Resend-link with wrong email / unpaid order → same generic message, no email; 4th try within an hour → 429
- [ ] Replay a notify payload with modified amount → order stays PENDING; replay a genuine PAID notify → no new token / email
- [ ] Headers score A on securityheaders.com
- [ ] `r2.dev` public URL disabled; private bucket returns 403 to anonymous GET
- [ ] No secrets in `.next/static`; env validation present
- [ ] Rate limits trigger (scripted burst); `ratelimits` collection has the TTL index
