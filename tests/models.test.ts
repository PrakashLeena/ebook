import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { Entitlement, Order, Resource, Subject } from "@/lib/db/models";

/** Run validators + pre("validate") hooks without a DB; return the invalid paths. */
async function invalidPaths(doc: { validate: () => Promise<void> }): Promise<string[]> {
  try {
    await doc.validate();
    return [];
  } catch (err) {
    return Object.keys((err as { errors?: Record<string, unknown> }).errors ?? {}).sort();
  }
}

const L3 = { ta: "த", en: "E", si: "ස" };

const baseResource = {
  level: "al",
  subjectId: new Types.ObjectId(),
  medium: "en",
  categoryId: new Types.ObjectId(),
  year: 2023,
  part: "full",
  title: L3,
  slug: "2023-al-physics-past-paper-en",
  r2Key: "free/al/physics/en/2023/abcd1234-full.pdf",
  fileName: "e-book_2023-al-physics-past-paper-en.pdf",
  sizeBytes: 1000,
  sha256: "a".repeat(64),
  createdBy: new Types.ObjectId(),
};

describe("Resource invariant isPaid ⇔ bucket ⇔ price", () => {
  it("accepts a free public resource", async () => {
    expect(await invalidPaths(new Resource({ ...baseResource, isPaid: false, bucket: "public" }))).toEqual([]);
  });

  it("accepts a paid private resource with a price and defaults watermark on", async () => {
    const doc = new Resource({ ...baseResource, isPaid: true, bucket: "private", priceCents: 50_000 });
    expect(await invalidPaths(doc)).toEqual([]);
    expect(doc.watermark).toBe(true);
  });

  it("rejects a paid resource in the public bucket", async () => {
    expect(
      await invalidPaths(new Resource({ ...baseResource, isPaid: true, bucket: "public", priceCents: 50_000 })),
    ).toEqual(["bucket"]);
  });

  it("rejects a paid resource without a price or below LKR 1.00", async () => {
    expect(await invalidPaths(new Resource({ ...baseResource, isPaid: true, bucket: "private" }))).toEqual(["priceCents"]);
    expect(
      await invalidPaths(new Resource({ ...baseResource, isPaid: true, bucket: "private", priceCents: 99 })),
    ).toContain("priceCents");
  });

  it("rejects a free resource in the private bucket or with a price", async () => {
    expect(await invalidPaths(new Resource({ ...baseResource, isPaid: false, bucket: "private" }))).toEqual(["bucket"]);
    expect(
      await invalidPaths(new Resource({ ...baseResource, isPaid: false, bucket: "public", priceCents: 500 })),
    ).toEqual(["priceCents"]);
  });

  it("rejects unknown fields (strict: throw)", () => {
    expect(() => new Resource({ ...baseResource, isPaid: false, bucket: "public", hacked: true })).toThrow();
  });

  it("enforces grade rules per level", async () => {
    const free = { ...baseResource, isPaid: false, bucket: "public" };
    expect(await invalidPaths(new Resource({ ...free, grade: 7 }))).toEqual(["grade"]); // A/L has no grade
    expect(await invalidPaths(new Resource({ ...free, level: "ol", grade: 11 }))).toEqual(["term"]);
    expect(await invalidPaths(new Resource({ ...free, level: "ol", grade: 11, term: 2 }))).toEqual([]);
    expect(await invalidPaths(new Resource({ ...free, level: "grade", grade: 11, term: 1 }))).toEqual(["grade"]);
  });

  it("rejects non-ASCII file names and slugs", async () => {
    const free = { ...baseResource, isPaid: false, bucket: "public" };
    expect(await invalidPaths(new Resource({ ...free, fileName: "ගණිතය.pdf", slug: "ගණිතය" }))).toEqual([
      "fileName",
      "slug",
    ]);
  });
});

describe("Subject", () => {
  it("defaults primaryStream to the first stream and checks membership", async () => {
    const ok = new Subject({ slug: "ict", level: "al", names: L3, streams: ["tech", "arts"] });
    expect(await invalidPaths(ok)).toEqual([]);
    expect(ok.primaryStream).toBe("tech");
    const bad = new Subject({ slug: "ict", level: "al", names: L3, streams: ["tech"], primaryStream: "arts" });
    expect(await invalidPaths(bad)).toEqual(["primaryStream"]);
  });

  it("rejects streams on non-A/L subjects", async () => {
    expect(await invalidPaths(new Subject({ slug: "maths", level: "ol", names: L3, streams: ["tech"] }))).toEqual([
      "streams",
    ]);
  });
});

describe("Order", () => {
  const order = {
    orderId: "EB-abcdefgh12345678",
    buyer: { firstName: "Kavya", lastName: "Perera", email: "Kavya@Example.lk", phone: "0771234567" },
    checkoutNonceHash: "b".repeat(64),
    items: [{ resourceId: new Types.ObjectId(), titleSnapshot: L3, priceCents: 50_000 }],
    amountCents: 50_000,
  };

  it("accepts a valid pending order with a 2 h expiry", async () => {
    const doc = new Order(order);
    expect(await invalidPaths(doc)).toEqual([]);
    expect(doc.status).toBe("PENDING");
    expect(doc.expiresAt.getTime() - Date.now()).toBeGreaterThan(119 * 60 * 1000);
  });

  it("rejects an amount that does not match the items", async () => {
    expect(await invalidPaths(new Order({ ...order, amountCents: 100 }))).toEqual(["amountCents"]);
  });

  it("needs a guest buyer and a checkout nonce hash (no user id)", async () => {
    expect(await invalidPaths(new Order({ ...order, buyer: undefined, checkoutNonceHash: undefined }))).toEqual(["buyer", "checkoutNonceHash"]);
    expect(new Order(order).buyer.email).toBe("kavya@example.lk");
    expect(() => new Order({ ...order, userId: new Types.ObjectId() })).toThrow(); // strict: unknown field
  });

  it("stores only sha256 hex digests for the token and nonce", async () => {
    expect(await invalidPaths(new Order({ ...order, downloadTokenHash: "c".repeat(64) }))).toEqual([]);
    expect(await invalidPaths(new Order({ ...order, downloadTokenHash: "not-a-hash" }))).toEqual(["downloadTokenHash"]);
    expect(await invalidPaths(new Order({ ...order, checkoutNonceHash: "x".repeat(43) }))).toEqual(["checkoutNonceHash"]);
  });

  it("rejects guessable order ids", async () => {
    expect(await invalidPaths(new Order({ ...order, orderId: "EB-1" }))).toEqual(["orderId"]);
  });
});

describe("Entitlement", () => {
  it("is keyed by orderId (unique), not by a user", () => {
    const indexes = Entitlement.schema.indexes();
    expect(indexes).toContainEqual([{ orderId: 1 }, expect.objectContaining({ unique: true })]);
    expect(Entitlement.schema.path("userId")).toBeUndefined();
  });
});
