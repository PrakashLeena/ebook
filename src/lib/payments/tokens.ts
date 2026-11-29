import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Secrets for guest purchases (docs/05-payments.md §6). Pure — no DB, no env — so it is unit-tested.
 *
 * - Download token: 32 random bytes (base64url, 43 chars), emailed in /[lang]/download/[orderId]?t=…
 *   Only sha256(token) is stored (Order.downloadTokenHash).
 * - Checkout nonce: 32 random bytes in an HttpOnly cookie on the buyer's browser; only its hash is
 *   stored (Order.checkoutNonceHash). It proves "this is the browser that started the checkout".
 * - Return-page copy of the token: AES-256-GCM sealed with a server key, deleted when shown once.
 */

export const TOKEN_BYTES = 32;
/** base64url of 32 bytes, no padding. */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const newSecret = (): string => randomBytes(TOKEN_BYTES).toString("base64url");

/** sha256 hex — what we store instead of the token / nonce. */
export const hashSecret = (secret: string): string => createHash("sha256").update(secret, "utf8").digest("hex");

const HEX64 = /^[a-f0-9]{64}$/;

/**
 * Constant-time "does this secret hash to the stored hash?". Hashing first makes both sides a
 * fixed 32 bytes, so timingSafeEqual never sees a length difference and nothing short-circuits.
 */
export function secretMatches(secret: unknown, storedHash: unknown): boolean {
  if (typeof secret !== "string" || !TOKEN_RE.test(secret)) return false;
  if (typeof storedHash !== "string" || !HEX64.test(storedHash)) return false;
  return timingSafeEqual(Buffer.from(hashSecret(secret), "hex"), Buffer.from(storedHash, "hex"));
}

// ── Checkout cookie: binds the return page to the browser that paid ─────────────────────────

/** `__Host-` (Secure, Path=/, no Domain) in production; plain name on http://localhost. */
export const checkoutCookieName = (secure: boolean) => (secure ? "__Host-eb_checkout" : "eb_checkout");

export const encodeCheckoutCookie = (orderId: string, nonce: string) => `${orderId}.${nonce}`;

export function parseCheckoutCookie(value: unknown): { orderId: string; nonce: string } | null {
  if (typeof value !== "string") return null;
  const m = /^(EB-[A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/.exec(value);
  return m ? { orderId: m[1], nonce: m[2] } : null;
}

/** True only for the cookie set by THIS order's checkout (order id matches AND nonce hash matches). */
export function checkoutCookieMatches(cookieValue: unknown, orderId: string, checkoutNonceHash: unknown): boolean {
  const parsed = parseCheckoutCookie(cookieValue);
  if (!parsed || parsed.orderId !== orderId) return false;
  return secretMatches(parsed.nonce, checkoutNonceHash);
}

// ── Sealed copy of the token for the one-time return-page reveal ────────────────────────────

const sealKey = (serverSecret: string) => createHash("sha256").update(`return-link:v1:${serverSecret}`).digest();

/** AES-256-GCM; the order id is bound as associated data so a sealed value can't be moved to another order. */
export function sealToken(token: string, orderId: string, serverSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(serverSecret), iv);
  cipher.setAAD(Buffer.from(orderId));
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function unsealToken(sealed: unknown, orderId: string, serverSecret: string): string | null {
  if (typeof sealed !== "string") return null;
  const parts = sealed.split(".");
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, data] = parts.map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", sealKey(serverSecret), iv);
    decipher.setAAD(Buffer.from(orderId));
    decipher.setAuthTag(tag);
    const token = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    return TOKEN_RE.test(token) ? token : null;
  } catch {
    return null;
  }
}
