# 05 — PayHere Payments, Guest Orders & Download Links

Reference: PayHere Checkout API (support.payhere.lk → API & Mobile SDK → Checkout API). Sandbox merchant for development.

> **Public users never log in.** Paid items are bought with a **guest checkout** (name, email,
> mobile). Access is tied to the **order**, proven by a private **download link** emailed after
> payment. Only admins have accounts (docs/06-security.md §1).

## 1. Config (`src/lib/payhere/config.ts`, `server-only`)
```ts
export const PAYHERE_URL = process.env.PAYHERE_MODE === "live"
  ? "https://www.payhere.lk/pay/checkout"
  : "https://sandbox.payhere.lk/pay/checkout";
```
The merchant secret is **domain-specific** in the PayHere dashboard — register the production domain (and a separate sandbox app for dev tunnel domain).

## 2. Hash (checkout) — `src/lib/payhere/hash.ts`
```ts
import { createHash } from "node:crypto";
const md5U = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
export const formatAmount = (cents: number) => (cents / 100).toFixed(2);   // "1000.00" — no commas

export function checkoutHash(merchantId: string, orderId: string, amountCents: number, currency: string, secret: string) {
  return md5U(merchantId + orderId + formatAmount(amountCents) + currency + md5U(secret));
}
```

## 3. Signature verify (notify) — `src/lib/payhere/verify.ts`
```ts
export function verifyNotify(p: NotifyPayload, secret: string) {
  const local = md5U(p.merchant_id + p.order_id + p.payhere_amount + p.payhere_currency + p.status_code + md5U(secret));
  return timingSafeEqualHex(local, p.md5sig);           // constant-time compare
}
```
Unit tests (`tests/payhere.test.ts`) with known vectors: amount formatting (`100` cents → `"1.00"`, `150000` → `"1500.00"`), hash uppercase, tampered amount fails, tampered status fails.

## 4. Flow
### 4.1 `POST /api/checkout` (guest — no login)
```
Origin check · rate limit (per hashed IP: 10/10 min, 30/day) · Turnstile ("checkout")
zod { resourceId, lang, buyer: { firstName, lastName, email, phone }, turnstileToken } .strict()
resource must be published && isPaid
ALWAYS a new order (no accounts to reuse one by):
   nonce = 32 random bytes (base64url)
   Order { orderId: "EB-"+nanoid(16), buyer, checkoutNonceHash: sha256(nonce),
           amountCents: resource.priceCents  ← price from DB, never from client
           status: PENDING, expiresAt: now+2h, items:[snapshot], lang }
Set-Cookie: __Host-eb_checkout=<orderId>.<nonce>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=7200
   (dev on http://localhost: name "eb_checkout", not Secure)
return { action: PAYHERE_URL, fields: {
   merchant_id, return_url: `${SITE}/${lang}/payment/return?order_id=…`, cancel_url: `${SITE}/${lang}/payment/cancel?order_id=…`,
   notify_url: `${SITE}/api/payhere/notify`,
   order_id, items: title.en (≤ 100 chars), currency: "LKR", amount: formatAmount(cents),
   first_name, last_name, email, phone   ← from order.buyer
   address: "N/A", city: "Colombo", country: "Sri Lanka", hash } }
```
Client builds a hidden `<form method="post" action=…>` and submits it. The hash is never computed in the browser.

### 4.2 `POST /api/payhere/notify` (called by PayHere server; `application/x-www-form-urlencoded`) — verification unchanged
```
parse formData → zod (all strings; status_code ∈ {"2","0","-1","-2","-3"})
order = Order.findOne({ orderId: order_id })           → if none: log + 200 (don't leak)
append notifyLog { statusCode, sigValid, ip }
checks (ALL must pass to mark PAID):
   1. verifyNotify(...) === true
   2. merchant_id === env PAYHERE_MERCHANT_ID
   3. payhere_amount === formatAmount(order.amountCents)
   4. payhere_currency === order.currency
   5. status_code === "2"
if pass and order.status ∉ {PAID, REFUNDED, CHARGEDBACK}:     ← idempotent (PayHere may retry)
   token = 32 random bytes (base64url)                         ← plaintext lives only in memory
   in a Mongo transaction:
     order.status = PAID, paidAt, payhere{…, card_no masked},
       downloadTokenHash = sha256(token), downloadTokenIssuedAt,
       returnLinkSealed = AES-256-GCM(token, key = sha256("return-link:v1:" + AUTH_SECRET), AAD = orderId)
     Entitlement.updateOne({ orderId }, { $setOnInsert: { resourceId, downloadsUsed: 0 }, $set: { revoked: false } }, { upsert: true })
   audit "order.paid"; after(): email the link /[lang]/download/[orderId]?t=<token> via Resend
status_code "0" → keep PENDING; "-1" → CANCELLED; "-2" → FAILED; "-3" → CHARGEDBACK + revoke entitlement
always respond 200 "OK" quickly
```
- This route is excluded from Origin/CSRF checks and from auth, but still rate limited (60/min/IP) and logs every call (never the token).
- A PayHere retry after PAID changes nothing and creates **no** new token.

### 4.3 Return / cancel pages (cookie-bound, no login)
- `/[lang]/payment/return?order_id=` → the order's status is shown **only if** the request carries this order's checkout cookie and `sha256(nonce)` equals `order.checkoutNonceHash` (constant-time). Anyone else (another device, a forwarded URL) only sees "Your link has been emailed" + "Get a new link".
- With the cookie: PENDING → poll `GET /api/orders/[orderId]/status?lang=` (same cookie check, else 404; 60/min/IP) every 2 s up to 60 s. PAID → the first render/poll **atomically `$unset`s `returnLinkSealed`**, decrypts it and shows the Download button **once**; later views say "check your email".
- `/[lang]/payment/cancel` → "Payment cancelled" + retry (back to the same checkout only for the cookie holder).
- The return URL never unlocks anything — only the notify webhook does.

## 5. Download links & entitlements
- **Entitlement is keyed by `orderId`** (unique) — `{ orderId, resourceId, downloadsUsed, revoked }`. No user ids anywhere.
- `/[lang]/download/[orderId]?t=<token>` (page, `noindex`, `Referrer-Policy: no-referrer`): `decideDownloadAccess()` (`src/lib/payments/access.ts`) — `secretMatches(t, order.downloadTokenHash)` (sha256 then `timingSafeEqual`), order PAID, entitlement not revoked. **Every** failure (wrong token, unknown order, refunded, charged back, revoked) → **403**. Viewing the page never spends a download.
- The page's **Download** button is a form `POST /api/orders/[orderId]/download` (`t`, `lang`) → same check → cap (`maxDownloadsPerPurchase`, default 5; 429 when used up) → watermark (**buyer email + order ID**, cached at `wm/{orderId}/{resourceId}.pdf`) → presigned GET (≤120 s) → **303**. POST, not GET, so email link scanners/prefetchers can't use up downloads.
- `GET /api/download/[id]` serves **free** files only; paid → 403 (navigation → the checkout page).
- Paid rows on public pages **always show Buy** (no per-visitor ownership lookup; `/api/me/entitlements` is gone).

### 5.1 Lost link — `/[lang]/resend-link`
- Form: email + order number (`EB-…`) + Turnstile ("resend") → `POST /api/resend-link`.
- Rate limits: 3/hour per (hashed email + IP), 10/day per IP.
- If email + orderId match a **PAID** order with active access → **rotate** the token (new hash, old links stop working, unrevealed return copy dropped) and email the new link — done in `after()` so a match and a miss take the same time.
- The response is **always the same generic message** (never reveals whether an order exists).

## 6. Order hygiene
- **Upgrading an existing database** from the old login-based model: run `npm run migrate:guest-orders` once (drops the old `{ userId, resourceId }` unique index on `entitlements` — it would block the second sale of an item — builds the new indexes, and reports legacy orders without a buyer).
- PENDING orders expire after 2 h. Every read treats a PENDING order past `expiresAt` as CANCELLED (`effectiveStatus()`, `src/lib/payments/expiry.ts`); a daily Vercel Cron (`30 20 * * *` UTC = 02:00 Asia/Colombo) → `/api/cron/expire-orders` (protected by `CRON_SECRET`) persists it.
- Admin (`/admin/orders`, per order, all audited): **refund** (PAID → REFUNDED + revoke), **revoke** (access off, order stays PAID), **grant** (restore access + reset counter), **resend link** (rotate token + email). Buyer name / email / phone are shown; search by order id or email.

## 7. Merchant-approval checklist (PayHere requires)
Public pages: Terms & Conditions, Privacy Policy, Refund/Return Policy (digital goods — e.g. refund only if file is defective/not delivered), Contact (email `info@ank.tech`, phone, business address), product prices in LKR visible, PayHere logo/banner in footer of store pages.

## 8. Dev testing
`cloudflared tunnel --url http://localhost:3000` → set that https URL as `NEXT_PUBLIC_SITE_URL` + add domain in the sandbox app → use PayHere sandbox test cards. Without `RESEND_API_KEY` in development the download-link email is printed to the server console.
