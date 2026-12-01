# 06 — Security

## 1. Authentication and roles

Better Auth serves both student and admin identities. Public sign-ups receive the `STUDENT`
role; only addresses in `ADMIN_EMAILS` receive `ADMIN`. Google OAuth and email OTP are supported.
Student OTP sends require Turnstile and IP/email+IP limits. The admin login at `/admin/login`
sends an explicit admin-audience marker; the server applies the allow-list, generic non-admin
response, admin OTP limits and Turnstile before sending. The student form cannot trigger an
admin OTP. A non-admin Google sign-in cannot create an admin.

Admin access remains allow-listed and requires a session created within the last 12 hours.
`requireAdmin()` checks role, allow-listed email, ban status and freshness on the server; proxy
cookie checks are only an early gate. Student account and library routes require an authenticated
`STUDENT` or `ADMIN` session; account deletion is student-only.

Cookies remain `HttpOnly`, `Secure` in production, `SameSite=Lax`, path `/`; the Lax setting is
needed for OAuth and PayHere return navigation. Sessions expire after 30 days with a daily
rolling update. Students may have at most two active sessions for library access; creating a
third revokes the oldest, and the account API can list or revoke a student's own sessions.
Admins retain their existing policy and are not subject to the student device cap.

Better Auth's bearer plugin supports native clients. Mobile clients should keep the issued token
only in platform SecureStore and send `Authorization: Bearer <token>` to library APIs; never put
tokens in local storage, URLs, logs or analytics. Web clients continue to use the session cookie.
Configure `AUTH_MOBILE_ORIGIN` for the production app scheme; Expo development origins are
trusted only in development. State-changing bearer requests may omit browser Origin, but must
still authenticate and validate the session.

## 2. Account and library API

- `GET /api/account` and `PATCH /api/account` return
  `{ profile: { id, name, email, preferredLang, preferredMedium, level?, grade?, phone? },
  sessions: [{ id, createdAt, userAgent, current }] }`; optional profile fields are omitted when
  unset and `createdAt` is an ISO-8601 string. The shape matches the strict shared mobile schema.
- `PATCH /api/account` accepts profile fields and returns the same response shape;
  `DELETE /api/account` deletes the
  student account and its sessions/auth accounts, and detaches historical orders/entitlements.
- `DELETE /api/account/sessions/{sessionId}` revokes only a session belonging to the caller.
- `GET /api/library` returns `{ items: [...] }`, only for non-revoked entitlements and paid
  orders owned by the signed-in user. Each item matches the strict shared library schema:
  `{ resourceId, title: { ta, en, si }, customTitle?, medium, pageCount, lastReadPage,
  coverUrl? }`. Localized title maps let the app select its active language. Page count is
  positive and progress is bounded to the item.
- `GET /api/library/{resourceId}` returns `{ item: { resourceId, title: { ta, en, si },
  customTitle?, medium, pageCount, lastReadPage, coverUrl?, orderId,
  watermark: { name, email } } }`.
- `POST /api/library/{resourceId}/progress` accepts `{ page }`; it cannot change ownership.
- `GET /api/library/{resourceId}/pages/{n}?w=800|1400` streams an authorized page image.

All account/library responses are `private, no-store` and `X-Robots-Tag: noindex, nofollow`.
Each library operation derives user identity from Better Auth, never from a client-supplied user
id. Page access requires an owned, paid, non-revoked entitlement, a published page-ready
resource, and a currently allowed student device. The page endpoint streams bytes from private
storage and never returns a presigned URL.

## 3. Paid-content protection

Paid PDFs are never sent to clients. The original stays in private R2 for admin re-rendering;
student access is limited to pre-rendered WebP pages, streamed through the application with
`Cache-Control: private, no-store`, inline content disposition and `X-Robots-Tag: noindex`.
The browser reader paints page images into a canvas and draws a user/order watermark into it.
Canvas, watermarking, disabling print/copy/context menu and shortcuts are deterrence, not
tamper-proof screenshot prevention; be accurate with buyers. Legacy paid download, resend and
token routes return `410 Gone`.

Page limits are applied per user and IP: 60 pages per five minutes and 600 per day. Exceeding
limits returns `429` and emits a security audit event. Account ownership is checked before
serving metadata, progress, or bytes. Library pages and APIs are noindex.

## 4. Proxy and route access

`src/proxy.ts` gates `/admin/*` and `/api/admin/*` (except the login page). Public free past
papers remain available without login. Proxy presence checks are not authorization: every
admin route/action must call `requireAdmin()` at its server boundary. Return/status pages must
check order ownership and never reveal download credentials.

## 5. Input validation and output

- Validate route params, query strings, JSON and form data with Zod; use strict schemas and
  allow-list fields.
- Object IDs are 24 hex characters; order IDs use the existing random `EB-…` format. Never
  spread request objects into Mongo filters or updates; construct database operations only from
  parsed values.
- Mongoose uses `sanitizeFilter` and `strictQuery`; trusted operators are explicit.
- React escapes rendered text. Avoid `dangerouslySetInnerHTML`; JSON-LD must be serialized
  safely.
- Do not log OTPs, auth/bearer tokens, payment secrets, raw IPs, full card data or private page
  URLs.

## 6. CSRF, Origin and CORS

For browser state-changing routes, require `Origin` to match `NEXT_PUBLIC_SITE_URL` (or
`AUTH_URL`) except PayHere notify and Better Auth endpoints. Authenticated mobile bearer
requests may omit Origin; the bearer token is still required. The server configures trusted
origins and the mobile scheme. Do not treat Origin as authentication. Never allow arbitrary
origins for cookie-authenticated writes.

PayHere notify remains server-to-server with no Origin header. Its MD5 verification, merchant,
amount, currency and status checks remain unchanged; see docs/05-payments.md.

## 7. Rate limiting

MongoDB fixed-window counters are shared across serverless instances and use a TTL index.
Blocked requests return `429` with `Retry-After`. Identifiers use hashes where applicable.

| Area | Limit |
|---|---|
| Student OTP send | per IP and email+IP window |
| Admin OTP send | 10/hour per IP and 3/15 minutes per email+IP |
| OTP verify | 5/15 minutes per email |
| Checkout | 10/10 minutes and 30/day per IP |
| Library page fetch | 60/5 minutes and 600/day per user and IP |
| PayHere notify | 60/minute per IP |
| Contact | 3/hour per IP |
| Admin API | 120/minute per admin |

Review rule configuration in `src/lib/security/ratelimit.ts`; never bypass it in production.

## 8. Turnstile

Server verification posts to Cloudflare Siteverify and checks success, hostname and action.
Tokens are single-use. The managed widget is required for student/admin OTP sends, checkout,
contact and other configured sensitive public forms. A configured Turnstile secret must not
reach client bundles.

## 9. Security headers

Keep the security-header decisions in docs/10 §0: COOP remains
`same-origin-allow-popups` for PayHere; do not switch to nonce-based CSP as a Lighthouse-only
change; verify existing HSTS, X-Frame-Options and CSP rather than duplicating them. Current
headers are set in `next.config.mjs`:

- CSP: default self; scripts/styles use the existing inline policy and explicit PayHere/Turnstile
  origins; images allow self/data/blob and the configured public R2 domain for public covers;
  frames allow PayHere and Turnstile; `frame-ancestors 'none'`, `base-uri 'self'`,
  `object-src 'none'`.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`,
  and `Permissions-Policy` restricting camera, microphone and geolocation.
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` preserves the PayHere popup flow.

Build the public R2 origin from environment configuration. Paid page images are fetched through
the app, not an external image origin.

## 10. Secrets, storage and configuration

Server-only modules include authentication, database, R2 client, PayHere, Turnstile and payment
logic. Environment variables are validated in `src/lib/env.ts`; production must fail fast when
required secrets are absent. `.env.example` contains placeholders only. Keep the R2 paid-pages
bucket private; public access is limited to approved public assets such as covers.

No paid PDF/page URL, bearer token, email OTP, PayHere merchant secret or R2 secret may appear in
client bundles or logs. `AUTH_MOBILE_ORIGIN` configures the app's trusted origin; it is not an
authentication secret.

## 11. Audit events

Audit security-relevant operations: admin auth and resource changes, paid publication and price
changes, payment transitions, refunds, chargebacks, grants/revocations, account/session actions
where configured, and page-rate-limit exceedance. Store hashed IP identifiers and minimal
metadata; never retain bearer credentials or raw payment payloads in logs.

## 12. Pre-launch checklist

- [ ] Admin non-allow-listed email receives the same generic response and no OTP; Google cannot
  grant admin. Admin freshness remains 12 hours.
- [ ] Student can sign in; third student session invalidates the oldest library device.
- [ ] Another user's account/session/order/entitlement IDs cannot be accessed or revoked.
- [ ] Page fetch without login, ownership, active entitlement, valid page/width or allowed
  device fails; successful response is bytes with no-store/noindex and no storage URL.
- [ ] Page burst limits return 429 and generate the audit event.
- [ ] Invalid PayHere signature/amount/currency/merchant/status creates no entitlement; valid
  replay is idempotent and only sends one library receipt.
- [ ] Legacy paid download and resend routes return 410.
- [ ] `r2.dev` public access is disabled for private pages; no secrets or tokens in
  `.next/static`.
- [ ] Verify CSP, HSTS, X-Frame-Options and COOP in deployed response headers.
- [ ] Real database, payment, and device checks run only with the appropriate configured
  environments; do not report them as locally verified otherwise.
