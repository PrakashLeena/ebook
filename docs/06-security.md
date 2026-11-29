# 06 — Security

## 1. Authentication (Better Auth)
- Providers: **Google OAuth** + **Email OTP** (6 digits, 10-min expiry, max 5 attempts, Turnstile before sending). No passwords.
- Session cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, 30-day rolling. (Not `Strict` — breaks PayHere return + WhatsApp links. CSRF is covered by Lax + Origin check below.)
- Admin: session must be fresh (< 12 h since login) for `/admin` — else re-auth. Optional: admin sign-in restricted to `ADMIN_EMAILS`.
- Helpers (`src/lib/auth/session.ts`, `server-only`):
  ```ts
  getSession(): Promise<Session | null>
  requireUser(): Promise<User>          // throws 401
  requireAdmin(): Promise<User>         // throws 403 unless role === "ADMIN" && !banned
  ```
  Every Server Action / route handler under admin calls `requireAdmin()` as its **first line**.

## 2. Proxy / middleware (`src/proxy.ts` or `middleware.ts`)
- Matcher: `/admin/:path*`, `/api/admin/:path*`, `/:lang/account`, `/:lang/checkout/:path*`.
- Cheap check: session cookie present → else redirect to `/{lang}/login?next=` (pages) or 401 JSON (api).
- Role is NOT trusted here (cookie only) — the real check is `requireAdmin()` on the server. Defence in depth.
- Also: redirect unknown `[lang]` to `/`; add `X-Robots-Tag: noindex` on `/admin`.

## 3. Input validation (Zod everywhere)
- `src/lib/validation/*.schema.ts`. Parse `params`, `searchParams`, JSON body and `formData`.
- ObjectIds: `z.string().regex(/^[a-f\d]{24}$/i)`. Slugs: `/^[a-z0-9-]{1,80}$/`. Years `int 1990–2100`.
- `z.object(...).strict()` — unknown keys rejected (blocks `role`, `isPaid`, `price` injection).
- Never spread request objects into Mongo queries/updates; build queries from parsed fields only. Set `mongoose.set("sanitizeFilter", true)` and `strictQuery: true` globally (blocks `$where`/`$gt` operator injection).
- Output: React escapes by default. Never use `dangerouslySetInnerHTML` except for JSON-LD (serialize with `JSON.stringify` and replace `<` with `<`).

## 4. CSRF / Origin
For every state-changing route except `/api/payhere/notify` and `/api/auth/*`: require `Origin` header === `NEXT_PUBLIC_SITE_URL` origin (`src/lib/security/origin.ts`). Server Actions already enforce this in Next.js; keep `serverActions.allowedOrigins` tight.

## 5. Rate limiting (`src/lib/security/ratelimit.ts`, Upstash sliding window)
| Key | Limit |
|---|---|
| download free (IP) | 30/min, 300/day |
| download paid (user) | 10/min |
| package ZIP (IP) | 5 / 10 min, 30/day |
| OTP send (email + IP) | 3 / 15 min |
| OTP verify (email) | 5 / 15 min |
| checkout (user) | 10 / 10 min |
| contact form (IP) | 3 / hour |
| admin api (user) | 120 / min |
| notify webhook (IP) | 60 / min |
IP = first value of `x-forwarded-for` set by Vercel; store **hashed** (`sha256(ip + AUTH_SECRET)`), never raw IPs in DB.
Return 429 with `Retry-After` and a localized friendly message.

## 6. Turnstile (`src/lib/security/turnstile.ts`)
Server POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response`, `remoteip`; check `success`, `hostname`, and `action` (`login`, `checkout`, `contact`, `package`). Tokens are single-use. Widget mode: "Managed".
Used on: OTP send, checkout, contact, ZIP package. **Not** on single free downloads (would hurt UX; rate limits cover it).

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
  "form-action 'self' https://www.payhere.lk https://sandbox.payhere.lk",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");
headers: [{ source: "/(.*)", headers: [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://www.payhere.lk\")" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },   // PayHere popup SDK
]}]
poweredByHeader: false
```
Build the R2 domain from env. If moving to nonce-based CSP later, drop `'unsafe-inline'` from script-src.

## 8. Secrets & config
- `import "server-only"` in `r2/client.ts`, `payhere/*`, `security/turnstile.ts`, `auth/*`, `db/*`.
- Validate env at boot with Zod (`src/lib/env.ts`) — app fails fast if a secret is missing.
- `.env*` in `.gitignore`; only `.env.example` committed. No secrets in client bundles (verify with `grep -r "MERCHANT_SECRET\|R2_SECRET" .next/static` → must be empty).

## 9. IDOR rules
- Ownership always from session: orders `{orderId, userId: session.user.id}`, entitlements `{userId: session.user.id}`.
- Public order IDs are random (nanoid 16), not sequential; Mongo `_id` never needed in public URLs for orders.
- Drafts/archived resources → 404 for non-admins on every route (pages and API).

## 10. Logging & audit
- `AuditLog` for: login as admin, create/update/publish/delete resource, price change, paid toggle, role change, refund/grant, dictionary edit.
- Structured server logs (no PII beyond user id, no tokens, no full card data — PayHere only sends masked).

## 11. Pre-launch audit checklist (Phase 8)
- [ ] `npm audit --omit=dev` → 0 high/critical
- [ ] OWASP Top 10 walk-through (A01 access control: try every admin API as USER/anon → 401/403; A03 injection: send `{"$gt":""}` in every field → 400)
- [ ] Try downloading a paid resource: anon → 401, non-owner → 403, owner after 5 downloads → 429
- [ ] Replay a notify payload with modified amount → order stays PENDING
- [ ] Return URL with someone else's order_id → 404
- [ ] Headers score A on securityheaders.com
- [ ] `r2.dev` public URL disabled; private bucket returns 403 to anonymous GET
- [ ] No secrets in `.next/static`; env validation present
- [ ] Rate limits trigger (scripted burst)
