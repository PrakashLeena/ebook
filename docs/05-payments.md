# 05 — PayHere Payments, Orders & Entitlements

Reference: PayHere Checkout API (support.payhere.lk → API & Mobile SDK → Checkout API). Sandbox merchant for development.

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
### 4.1 `POST /api/checkout` (logged-in)
```
requireUser · Origin check · Turnstile · rate limit 10/10min/user · zod { resourceId }
resource must be published && isPaid
if Entitlement exists → 409 "already owned" (UI shows Download)
reuse an existing PENDING, unexpired order for (user, resource) or create:
   Order { orderId: "EB-"+nanoid(16), amountCents: resource.priceCents  ← price from DB, never from client
           status: PENDING, expiresAt: now+2h, items:[snapshot] }
return { action: PAYHERE_URL, fields: {
   merchant_id, return_url: `${SITE}/${lang}/payment/return?order_id=…`, cancel_url: `${SITE}/${lang}/payment/cancel?order_id=…`,
   notify_url: `${SITE}/api/payhere/notify`,
   order_id, items: title.en (≤ 100 chars), currency: "LKR", amount: formatAmount(cents),
   first_name, last_name, email, phone, address: "N/A", city: "Colombo", country: "Sri Lanka",
   custom_1: userId, hash } }
```
Client builds a hidden `<form method="post" action=…>` and submits it (or uses the PayHere JS SDK popup with the same server-made fields). The hash is never computed in the browser.

### 4.2 `POST /api/payhere/notify` (called by PayHere server; `application/x-www-form-urlencoded`)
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
if pass and order.status !== "PAID":                     ← idempotent (PayHere may retry)
   in a Mongo transaction:
     order.status = PAID, paidAt, payhere{payment_id, method, status_message, card_no masked}
     Entitlement.updateOne({userId, resourceId}, {$setOnInsert:{orderId, downloadsUsed:0}}, {upsert:true})
   audit "order.paid"; send receipt email (async)
status_code "0" → keep PENDING; "-1" → CANCELLED; "-2" → FAILED; "-3" → CHARGEDBACK + revoke entitlement
always respond 200 "OK" quickly
```
- This route is excluded from Origin/CSRF checks and from auth, but still rate limited (generous: 60/min/IP) and logs every call.
- Do **not** trust `custom_1` for ownership — use `order.userId`.

### 4.3 Return / cancel pages
- `/[lang]/payment/return?order_id=` → server reads order **only if it belongs to the session user** (else 404) → if PAID show Download; else client polls `GET /api/orders/[orderId]/status` (same ownership check) every 2 s up to 60 s.
- `/[lang]/payment/cancel` → "Payment cancelled" + retry button.

## 5. Order hygiene
- PENDING orders expire after 2 h. Every read treats a PENDING order past `expiresAt` as CANCELLED (`effectiveStatus()`, `src/lib/payments/expiry.ts`); a daily Vercel Cron (`30 20 * * *` UTC = 02:00 Asia/Colombo) → `/api/cron/expire-orders` (protected by `CRON_SECRET`) persists it.
- Admin can: view order + notify log, mark refunded (revokes entitlement), grant a free entitlement (audited).

## 6. Merchant-approval checklist (PayHere requires)
Public pages: Terms & Conditions, Privacy Policy, Refund/Return Policy (digital goods — e.g. refund only if file is defective/not delivered), Contact (email `info@ank.tech`, phone, business address), product prices in LKR visible, PayHere logo/banner in footer of store pages.

## 7. Dev testing
`cloudflared tunnel --url http://localhost:3000` → set that https URL as `NEXT_PUBLIC_SITE_URL` + add domain in the sandbox app → use PayHere sandbox test cards.
