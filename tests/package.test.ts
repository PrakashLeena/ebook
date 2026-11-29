import { describe, expect, it } from "vitest";

import { matchesMagic } from "@/lib/r2/finalise";
import { bundleKey, freeKey, paidKey, publicObjectUrl, tmpUploadKey, watermarkKey } from "@/lib/r2/keys";
import { checkPackageLimits, PACKAGE_LIMITS, packageRequestSchema } from "@/lib/validation/package.schema";
import { asciiName, packageHash, splitFreePaid } from "@/lib/zip/packageHash";

const A = "64b7f0c2a1b2c3d4e5f60718";
const B = "64b7f0c2a1b2c3d4e5f60719";
const C = "64b7f0c2a1b2c3d4e5f6071a";
const SHA = "a".repeat(64);
const T = new Date("2026-11-01T10:00:00Z");

describe("packageHash", () => {
  it("is deterministic and order-independent", () => {
    expect(packageHash([A, B, C], T)).toBe(packageHash([C, A, B], T));
    expect(packageHash([A, B], T)).toBe(packageHash([B, A, A], T)); // duplicates ignored
    expect(packageHash([A.toUpperCase(), B], T)).toBe(packageHash([A, B], T));
    expect(packageHash([A, B], T)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("changes when the file set or any file's updatedAt changes", () => {
    expect(packageHash([A, B], T)).not.toBe(packageHash([A, C], T));
    expect(packageHash([A, B], T)).not.toBe(packageHash([A], T));
    expect(packageHash([A, B], T)).not.toBe(packageHash([A, B], new Date(T.getTime() + 1)));
  });

  it("caches different ZIP layouts of the same files apart", () => {
    const range = packageHash([A, B], T, "e-book_AL_Physics_2021-2023_EN");
    const pkg = packageHash([B, A], T, "e-book_AL_Bio-Maths_2021-2023_EN");
    expect(range).not.toBe(pkg);
    expect(packageHash([B, A], T, "e-book_AL_Physics_2021-2023_EN")).toBe(range);
  });
});

describe("splitFreePaid (free-only ZIPs)", () => {
  it("never puts a paid resource in the free list", () => {
    const rows = [
      { id: "1", isPaid: false },
      { id: "2", isPaid: true },
      { id: "3", isPaid: false },
      { id: "4", isPaid: true },
    ];
    const { free, paid } = splitFreePaid(rows);
    expect(free.map((r) => r.id)).toEqual(["1", "3"]);
    expect(paid.map((r) => r.id)).toEqual(["2", "4"]);
    expect(free.every((r) => !r.isPaid)).toBe(true);
  });
});

describe("package request schema — range limits", () => {
  const range = { kind: "range", subjectId: A, medium: "en", categoryId: B, turnstileToken: "t".repeat(20) };
  const pkg = {
    kind: "package",
    level: "al",
    stream: "bio-maths",
    subjectIds: [A, B],
    medium: "si",
    mode: "range",
    turnstileToken: "t".repeat(20),
  };
  const ok = (body: object) => packageRequestSchema.safeParse(body).success;

  it("accepts up to 15 years", () => {
    expect(ok({ ...range, fromYear: 2010, toYear: 2025 })).toBe(true);
    expect(ok({ ...range, fromYear: 2023, toYear: 2023 })).toBe(true);
  });
  it("rejects more than 15 years and reversed ranges", () => {
    expect(ok({ ...range, fromYear: 2009, toYear: 2025 })).toBe(false);
    expect(ok({ ...range, fromYear: 2024, toYear: 2020 })).toBe(false);
    expect(ok({ ...range, fromYear: 1980, toYear: 1985 })).toBe(false); // before 1990
  });
  it("checks package modes", () => {
    expect(ok({ ...pkg, fromYear: 2020, toYear: 2023 })).toBe(true);
    expect(ok({ ...pkg, mode: "single", year: 2023 })).toBe(true);
    expect(ok({ ...pkg, mode: "single" })).toBe(false); // no year
    expect(ok({ ...pkg, fromYear: 2020 })).toBe(false); // missing toYear
    expect(ok({ ...pkg, stream: undefined, fromYear: 2020, toYear: 2023 })).toBe(false); // A/L needs stream
    expect(ok({ ...pkg, subjectIds: [A, A], fromYear: 2020, toYear: 2023 })).toBe(false); // duplicates
    expect(ok({ ...pkg, subjectIds: [A, B, C, A, B, C, A].map((x, i) => x.slice(0, 22) + String(i).padStart(2, "0")), fromYear: 2020, toYear: 2023 })).toBe(false); // > 6
  });
  it("rejects unknown keys and operator injection", () => {
    expect(ok({ ...range, fromYear: 2020, toYear: 2023, isPaid: false })).toBe(false);
    expect(ok({ ...range, subjectId: { $gt: "" }, fromYear: 2020, toYear: 2023 })).toBe(false);
    expect(ok({ ...range, fromYear: "2020", toYear: 2023 })).toBe(false);
  });
});

describe("checkPackageLimits", () => {
  const file = (sizeBytes: number) => ({ sizeBytes });
  it("allows up to 150 files and 600 MB", () => {
    expect(checkPackageLimits(Array.from({ length: PACKAGE_LIMITS.maxFiles }, () => file(1000))).ok).toBe(true);
    expect(checkPackageLimits([file(PACKAGE_LIMITS.maxBytes)]).ok).toBe(true);
  });
  it("rejects 151 files or more than 600 MB", () => {
    expect(checkPackageLimits(Array.from({ length: PACKAGE_LIMITS.maxFiles + 1 }, () => file(1)))).toEqual({ ok: false, reason: "too-many" });
    expect(checkPackageLimits([file(PACKAGE_LIMITS.maxBytes), file(1)])).toEqual({ ok: false, reason: "too-large" });
  });
});

describe("R2 keys", () => {
  it("builds the documented key scheme", () => {
    expect(freeKey({ level: "al", subjectSlug: "physics", medium: "ta", year: 2023, sha256: SHA, part: "marking-scheme" })).toBe(
      "free/al/physics/ta/2023/aaaaaaaa-marking-scheme.pdf",
    );
    expect(freeKey({ level: "grade", subjectSlug: "maths", medium: "si", grade: 7, sha256: SHA, part: "full" })).toBe(
      "free/grade/maths/si/grade-7/aaaaaaaa-full.pdf",
    );
    expect(paidKey(A, SHA)).toBe(`paid/${A}/aaaaaaaa.pdf`);
    expect(watermarkKey("EB-abc_DEF-1234567", A)).toBe(`wm/EB-abc_DEF-1234567/${A}.pdf`);
    expect(watermarkKey("admin-grant:xyz", A)).toBe(`wm/admin-grant-xyz/${A}.pdf`);
    expect(bundleKey(SHA)).toBe(`bundles/${SHA}.zip`);
    expect(tmpUploadKey("123e4567-e89b-12d3-a456-426614174000", "application/pdf")).toBe(
      "uploads/tmp/123e4567-e89b-12d3-a456-426614174000.pdf",
    );
  });
  it("rejects unsafe inputs", () => {
    expect(() => freeKey({ level: "al", subjectSlug: "../x", medium: "en", sha256: SHA, part: "full" })).toThrow();
    expect(() => paidKey("not-an-id", SHA)).toThrow();
    expect(() => bundleKey("../../etc")).toThrow();
  });
  it("encodes public URLs per segment", () => {
    expect(publicObjectUrl("https://files.example.lk/", "free/al/x y.pdf")).toBe("https://files.example.lk/free/al/x%20y.pdf");
  });
  it("matches file signatures", () => {
    expect(matchesMagic(new TextEncoder().encode("%PDF-1.7\n"), "application/pdf")).toBe(true);
    expect(matchesMagic(new TextEncoder().encode("<html>"), "application/pdf")).toBe(false);
    expect(matchesMagic(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), "application/zip")).toBe(true);
  });
});

describe("asciiName", () => {
  it("makes safe ZIP folder names", () => {
    expect(asciiName("Combined Mathematics")).toBe("Combined-Mathematics");
    expect(asciiName("Logic & Scientific Method")).toBe("Logic-Scientific-Method");
    expect(asciiName("ගණිතය")).toBe("files");
  });
});
