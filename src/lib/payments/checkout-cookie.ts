import "server-only";

import { cookies } from "next/headers";

import { ORDER_TTL_MS } from "@/lib/db/models";
import { isProduction } from "@/lib/runtime";

import { checkoutCookieMatches, checkoutCookieName, encodeCheckoutCookie } from "./tokens";

const secure = () => isProduction();

/**
 * Short-lived HttpOnly cookie binding the return page to the browser that started the checkout.
 * SameSite=Lax so it is sent on PayHere's top-level redirect back to /[lang]/payment/return.
 * Lives as long as a PENDING order can still be paid. One cookie per browser: a newer checkout replaces it.
 */
export async function setCheckoutCookie(orderId: string, nonce: string): Promise<void> {
  (await cookies()).set(checkoutCookieName(secure()), encodeCheckoutCookie(orderId, nonce), {
    httpOnly: true,
    secure: secure(),
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ORDER_TTL_MS / 1000),
  });
}

/** True only in the browser that started THIS order's checkout (order id + nonce hash, constant-time). */
export async function hasCheckoutCookie(orderId: string, checkoutNonceHash: string | null | undefined): Promise<boolean> {
  const value = (await cookies()).get(checkoutCookieName(secure()))?.value;
  return checkoutCookieMatches(value, orderId, checkoutNonceHash);
}
