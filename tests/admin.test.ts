import { describe, expect, it } from "vitest";

import { parseFileName } from "@/lib/admin/filenameParser";
import { bulkCreateSchema, createResourceSchema, presetSchema, resourceMetaSchema, subjectSchema } from "@/lib/validation/admin.schema";

const NOW = new Date("2026-11-29T00:00:00Z");

describe("bulk-upload filename parser", () => {
  it.each([
    ["physics_2022_p1.pdf", { year: 2022, part: "part-1" }],
    ["physics_2022_p2.pdf", { year: 2022, part: "part-2" }],
    ["physics_2022_ms.pdf", { year: 2022, part: "marking-scheme" }],
    ["Chemistry 2019 Marking Scheme.pdf", { year: 2019, part: "marking-scheme" }],
    ["al-ict-2021-mcq.pdf", { year: 2021, part: "part-1" }],
    ["2020 essay.pdf", { year: 2020, part: "part-2" }],
    ["maths_2023_part 3.pdf", { year: 2023, part: "part-3" }],
    ["grade7_maths_t2_2024.pdf", { year: 2024, term: 2 }],
    ["science term 3 2023 answers.pdf", { year: 2023, term: 3, part: "answers" }],
    ["notes.pdf", {}],
  ])("%s", (name, expected) => {
    expect(parseFileName(name, NOW)).toEqual(expected);
  });

  it("ignores impossible years and digits inside other numbers", () => {
    expect(parseFileName("physics_1899_p1.pdf", NOW).year).toBeUndefined();
    expect(parseFileName("code_120225_p1.pdf", NOW).year).toBeUndefined();
    expect(parseFileName("paper_2031.pdf", NOW).year).toBeUndefined(); // > next year
  });
});

const ID = "64b7f0c2a1b2c3d4e5f60718";
const meta = {
  medium: "si",
  level: "al",
  subjectId: ID,
  categoryId: ID,
  year: 2024,
  part: "part-1",
  isPaid: false,
  watermark: false,
  maxDownloadsPerPurchase: 5,
};
const upload = { tmpKey: "uploads/tmp/123e4567-e89b-12d3-a456-426614174000.pdf", size: 1000, sha256: "a".repeat(64) };

describe("shared resource schema (form + API)", () => {
  const ok = (v: object) => resourceMetaSchema.safeParse(v).success;

  it("accepts a valid free A/L paper", () => expect(ok(meta)).toBe(true));
  it("requires a price when paid", () => {
    expect(ok({ ...meta, isPaid: true })).toBe(false);
    expect(ok({ ...meta, isPaid: true, priceCents: 20_000 })).toBe(true);
    expect(ok({ ...meta, isPaid: true, priceCents: 50 })).toBe(false); // < Rs. 1
  });
  it("enforces grade rules", () => {
    expect(ok({ ...meta, grade: 7 })).toBe(false); // A/L has no grade
    expect(ok({ ...meta, level: "grade" })).toBe(false); // grade needed
    expect(ok({ ...meta, level: "grade", grade: 7, term: 2 })).toBe(true);
    expect(ok({ ...meta, level: "ol", grade: 11 })).toBe(false); // needs term
    expect(ok({ ...meta, level: "ol", grade: 11, term: 1 })).toBe(true);
  });
  it("rejects unknown keys and operators (role / isPaid injection, $where)", () => {
    expect(ok({ ...meta, role: "ADMIN" })).toBe(false);
    expect(ok({ ...meta, subjectId: { $ne: null } })).toBe(false);
  });
  it("create needs a well-formed tmp upload key", () => {
    expect(createResourceSchema.safeParse({ ...meta, upload, status: "published" }).success).toBe(true);
    expect(createResourceSchema.safeParse({ ...meta, upload: { ...upload, tmpKey: "paid/x.pdf" }, status: "published" }).success).toBe(false);
    expect(createResourceSchema.safeParse({ ...meta, upload, status: "archived" }).success).toBe(false);
  });
  it("bulk rows inherit shared rules", () => {
    const shared = { medium: "en", level: "grade", subjectId: ID, categoryId: ID, isPaid: false, status: "draft" };
    expect(bulkCreateSchema.safeParse({ shared, rows: [{ grade: 7, term: 1, part: "full", upload }] }).success).toBe(true);
    const bad = bulkCreateSchema.safeParse({ shared, rows: [{ part: "full", upload }] });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0].path.slice(0, 2)).toEqual(["rows", 0]);
  });
});

describe("catalog schemas", () => {
  const names = { en: "Agri", si: "කෘෂි", ta: "விவசாயம்" };
  it("subject streams + primary stream", () => {
    const base = { slug: "agriculture", level: "al", names, streams: ["bio-maths", "commerce"], grades: [], mediums: ["en"], order: 1, active: true };
    expect(subjectSchema.safeParse(base).success).toBe(true);
    expect(subjectSchema.safeParse({ ...base, primaryStream: "tech" }).success).toBe(false);
    expect(subjectSchema.safeParse({ ...base, streams: [] }).success).toBe(false);
    expect(subjectSchema.safeParse({ ...base, level: "ol" }).success).toBe(false);
    expect(subjectSchema.safeParse({ ...base, slug: "Bad Slug" }).success).toBe(false);
  });
  it("presets need a stream at A/L only", () => {
    const base = { slug: "x", names, level: "al", subjectIds: [ID], order: 1, active: true };
    expect(presetSchema.safeParse(base).success).toBe(false);
    expect(presetSchema.safeParse({ ...base, stream: "tech" }).success).toBe(true);
    expect(presetSchema.safeParse({ ...base, level: "ol", stream: "tech" }).success).toBe(false);
  });
});
