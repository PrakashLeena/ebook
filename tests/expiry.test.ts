import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import { activePendingFilter, effectiveStatus, effectiveStatusFilter, isExpiredPending } from "@/lib/payments/expiry";

const NOW = new Date("2026-11-29T10:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe("order expiry without the cron", () => {
  it("a PENDING order past expiresAt reads as CANCELLED", () => {
    const order = { status: "PENDING" as const, expiresAt: ago(1) };
    expect(isExpiredPending(order, NOW)).toBe(true);
    expect(effectiveStatus(order, NOW)).toBe("CANCELLED");
  });

  it("a PENDING order before expiresAt (or exactly at it) stays PENDING", () => {
    expect(effectiveStatus({ status: "PENDING", expiresAt: later(60_000) }, NOW)).toBe("PENDING");
    expect(effectiveStatus({ status: "PENDING", expiresAt: NOW }, NOW)).toBe("PENDING");
  });

  it("accepts serialized dates and ignores a missing expiresAt", () => {
    expect(effectiveStatus({ status: "PENDING", expiresAt: ago(5).toISOString() }, NOW)).toBe("CANCELLED");
    expect(effectiveStatus({ status: "PENDING", expiresAt: null }, NOW)).toBe("PENDING");
  });

  it("never changes non-PENDING orders, however old", () => {
    for (const status of ["PAID", "FAILED", "CANCELLED", "REFUNDED", "CHARGEDBACK"] as const) {
      expect(effectiveStatus({ status, expiresAt: ago(86_400_000) }, NOW)).toBe(status);
    }
  });

  it("checkout reuse and the admin PENDING filter only match unexpired orders", () => {
    expect(activePendingFilter(NOW)).toMatchObject({ status: "PENDING", expiresAt: { $gte: NOW } });
    expect(effectiveStatusFilter("PENDING", NOW)).toMatchObject({ status: "PENDING", expiresAt: { $gte: NOW } });
  });

  it("the admin CANCELLED filter includes expired PENDING orders", () => {
    expect(effectiveStatusFilter("CANCELLED", NOW)).toMatchObject({
      $or: [{ status: "CANCELLED" }, { status: "PENDING", expiresAt: { $lt: NOW } }],
    });
    expect(effectiveStatusFilter("PAID", NOW)).toEqual({ status: "PAID" });
    expect(effectiveStatusFilter(undefined, NOW)).toEqual({});
  });

  it("the operators survive sanitizeFilter (they are marked trusted)", () => {
    expect(mongoose.sanitizeFilter(activePendingFilter(NOW))).toMatchObject({ expiresAt: { $gte: NOW } });
    // Copy first, as Query.merge() does — a trusted() on the outer object would not survive that.
    const cancelled = mongoose.sanitizeFilter({ ...effectiveStatusFilter("CANCELLED", NOW) }) as {
      $or: [unknown, { expiresAt: Record<string, unknown> }];
    };
    expect(Object.keys(cancelled.$or[1].expiresAt)).toEqual(["$lt"]); // not rewritten to { $eq: { $lt } }
    expect(cancelled.$or[1].expiresAt.$lt).toBe(NOW);
  });
});
