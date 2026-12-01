import { describe, expect, it } from "vitest";

import { catalogSelectors, type Catalog } from "@/shared/catalog";
import { resourceListResponseSchema } from "@/shared/resources";

const l3 = { ta: "භෞතික විද්‍යාව", en: "Physics", si: "Physics" };

describe("shared mobile catalog", () => {
  it("orders a stream's own subjects before cross-listed subjects", () => {
    const catalog: Catalog = {
      subjects: [
        {
          id: "shared",
          slug: "agricultural-science",
          level: "al",
          names: l3,
          streams: ["bio-maths", "tech"],
          primaryStream: "tech",
          grades: [],
          mediums: ["en"],
          order: 0,
        },
        {
          id: "own",
          slug: "physics",
          level: "al",
          names: l3,
          streams: ["bio-maths"],
          primaryStream: "bio-maths",
          grades: [],
          mediums: ["en"],
          order: 1,
        },
      ],
      categories: [],
      sources: [],
      presets: [],
    };

    expect(catalogSelectors.streamSubjects(catalog, "bio-maths", "en").map((subject) => subject.id)).toEqual(["own", "shared"]);
    expect(catalogSelectors.streamSubjects(catalog, "bio-maths", "ta")).toEqual([]);
  });
});

describe("shared mobile resource schema", () => {
  it("accepts public resource fields and rejects storage internals", () => {
    const item = {
      id: "507f1f77bcf86cd799439011",
      slug: "2023-al-physics-past-paper-english-medium",
      categoryId: "507f1f77bcf86cd799439012",
      year: 2023,
      part: "full",
      title: l3,
      isPaid: false,
      sizeBytes: 1200,
      mime: "application/pdf",
    };

    expect(resourceListResponseSchema.parse({ items: [item] }).items).toHaveLength(1);
    expect(resourceListResponseSchema.safeParse({ items: [{ ...item, r2Key: "private/file.pdf" }] }).success).toBe(false);
    expect(resourceListResponseSchema.safeParse({ items: [{ ...item, coverKey: "private/cover.webp" }] }).success).toBe(false);
  });
});
