import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Signed attempt token (docs/18 S5): `base64url(JSON{s,t,d,j}).base64url(HMAC-SHA256)`.
 *  s = set id, t = server start time (ms), d = duration (s), j = random attempt id.
 * The countdown is computed from `t`, so a refresh or a sleeping tab can neither reset nor extend
 * it, and the submit route trusts only what this signature covers. Pure (secret passed in).
 */
export type AttemptClaims = { s: string; t: number; d: number; j: string };

const keyFor = (secret: string) => createHmac("sha256", "mcq-attempt:v1").update(secret).digest();
const sign = (body: string, secret: string) => createHmac("sha256", keyFor(secret)).update(body).digest("base64url");

export function signAttempt(setId: string, durationSec: number, secret: string, now = Date.now()): { token: string; claims: AttemptClaims } {
  const claims: AttemptClaims = { s: setId, t: now, d: durationSec, j: randomBytes(12).toString("base64url") };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return { token: `${body}.${sign(body, secret)}`, claims };
}

/** Claims of a genuine token for this set, or null. Tokens older than `maxAgeMs` are refused. */
export function verifyAttempt(token: string, setId: string, secret: string, now = Date.now(), maxAgeMs = 24 * 3600_000): AttemptClaims | null {
  const m = /^([A-Za-z0-9_-]{10,500})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const expected = Buffer.from(sign(m[1], secret));
  const given = Buffer.from(m[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const c = claims as Partial<AttemptClaims>;
  if (typeof c.s !== "string" || typeof c.t !== "number" || typeof c.d !== "number" || typeof c.j !== "string") return null;
  if (c.s !== setId || c.t > now + 60_000 || now - c.t > maxAgeMs) return null;
  return c as AttemptClaims;
}
