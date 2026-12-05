import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Category, Entitlement, Order, Resource, Subject } from "@/lib/db/models";

/** The always-free check (docs/13 B1) looks up the category slug; stub it (no DB in unit tests). */
function stubCategorySlug(slug: string) {
  return vi.spyOn(Category, "findById").mockReturnValue({ lean: async () => ({ slug }) } as unknown as ReturnType<typeof Category.findById>);
}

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
  beforeEach(() => {
    stubCategorySlug("elaboration-books");
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps elaborations in the private bucket, free ones too; HTML/video only for elaborations (docs/13 B2)", async () => {
    vi.restoreAllMocks();
    stubCategorySlug("elaborations");
    const elab = { ...baseResource, r2Key: "elab/0123456789abcdef01234567/abcdef01/index.html", mime: "text/html" };
    expect(await invalidPaths(new Resource({ ...elab, format: "html-notes", isPaid: false, bucket: "private" }))).toEqual([]);
    expect(await invalidPaths(new Resource({ ...elab, format: "html-notes", isPaid: true, bucket: "private", priceCents: 50_000, status: "published" }))).toEqual([]);
    expect(await invalidPaths(new Resource({ ...elab, format: "html-notes", isPaid: false, bucket: "public" }))).toEqual(["bucket"]);
    expect(await invalidPaths(new Resource({ ...elab, format: "html-video", isPaid: false, bucket: "private" }))).toEqual(["audioKey"]);
    expect(await invalidPaths(new Resource({ ...baseResource, format: "pdf", isPaid: false, bucket: "private", status: "published" }))).toEqual(["pagesReady"]);
    vi.restoreAllMocks();
    stubCategorySlug("short-notes");
    expect(await invalidPaths(new Resource({ ...elab, format: "html-notes", isPaid: true, bucket: "private", priceCents: 50_000 }))).toEqual(["format"]);
  });

  it("rejects a paid resource in an always-free paper category (docs/13 B1)", async () => {
    vi.restoreAllMocks();
    for (const slug of ["past-papers", "term-papers", "model-papers"]) {
      stubCategorySlug(slug);
      const doc = new Resource({ ...baseResource, isPaid: true, bucket: "private", priceCents: 50_000 });
      expect(await invalidPaths(doc), slug).toEqual(["isPaid"]);
      vi.restoreAllMocks();
    }
    stubCategorySlug("past-papers");
    expect(await invalidPaths(new Resource({ ...baseResource, isPaid: false, bucket: "public" }))).toEqual([]);
  });

  it("accepts a free public resource", async () => {
    expect(await invalidPaths(new Resource({ ...baseResource, isPaid: false, bucket: "public" }))).toEqual([]);
  });

  it("accepts a paid private resource with a price and defaults watermark on", async () => {
    const doc = new Resource({ ...baseResource, isPaid: true, bucket: "private", priceCents: 50_000 });
    expect(await invalidPaths(doc)).toEqual([]);
    expect(doc.watermark).toBe(true);
  });

  it("blocks publishing paid resources until both page variants are ready", async () => {
    const pending = new Resource({
      ...baseResource,
      isPaid: true,
      bucket: "private",
      priceCents: 50_000,
      status: "published",
    });
    expect(await invalidPaths(pending)).toContain("pagesReady");

    const ready = new Resource({
      ...baseResource,
      isPaid: true,
      bucket: "private",
      priceCents: 50_000,
      status: "published",
      pageCount: 12,
      pagesPrefix: `pages/${new Types.ObjectId()}/abcdef01/`,
      pagesReady: true,
      pageWidths: [800, 1400],
    });
    expect(await invalidPaths(ready)).toEqual([]);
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
    userId: "student-account-id",
    buyer: { firstName: "Kavya", lastName: "Perera", email: "Kavya@Example.lk", phone: "0771234567" },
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

  it("keeps the payment buyer snapshot and student owner", async () => {
    expect(await invalidPaths(new Order({ ...order, buyer: undefined }))).toEqual(["buyer"]);
    expect(new Order(order).buyer.email).toBe("kavya@example.lk");
    expect(new Order(order).userId).toBe("student-account-id");
  });

  it("rejects guessable order ids", async () => {
    expect(await invalidPaths(new Order({ ...order, orderId: "EB-1" }))).toEqual(["orderId"]);
  });
});

describe("Entitlement", () => {
  it("is keyed by user, resource and unique order id", () => {
    const indexes = Entitlement.schema.indexes();
    expect(indexes).toContainEqual([{ orderId: 1 }, expect.objectContaining({ unique: true })]);
    expect(Entitlement.schema.path("userId")).toBeDefined();
    expect(Entitlement.schema.path("lastReadPage")).toBeDefined();
  });
});
