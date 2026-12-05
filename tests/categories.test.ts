import { describe, expect, it } from "vitest";

import { ALWAYS_FREE_CATEGORY_SLUGS, isAlwaysFreeCategory } from "@/shared/categories";

describe("always-free categories (docs/13 B1)", () => {
  it("covers every paper category", () => {
    expect([...ALWAYS_FREE_CATEGORY_SLUGS].sort()).toEqual(
      ["fwc-papers", "model-papers", "past-papers", "provincial-papers", "school-papers", "term-papers", "university-papers"],
    );
    for (const slug of ALWAYS_FREE_CATEGORY_SLUGS) expect(isAlwaysFreeCategory(slug)).toBe(true);
  });

  it("leaves books, notes and elaborations sellable", () => {
    for (const slug of ["elaborations", "elaboration-books", "short-notes", "resource-books", "", undefined, null]) {
      expect(isAlwaysFreeCategory(slug)).toBe(false);
    }
  });
});
