import { describe, expect, it, vi } from "vitest";

// The DB doc deliberately contains answers + explanations: the public loader must still never return them.
const findOne = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/db/connect", () => ({ connectDb: vi.fn(async () => ({})) }));
vi.mock("@/lib/db/models", () => ({ McqSet: { findOne }, McqAttempt: {} }));

const { getPracticeSet } = await import("@/lib/db/queries/practice");

const doc = {
  _id: "64b000000000000000000001",
  slug: "2021-al-physics-mcq-tamil-medium",
  level: "al",
  subjectId: "64b000000000000000000002",
  medium: "ta",
  year: 2021,
  paperId: "64b000000000000000000003",
  title: { ta: "t", en: "e", si: "s" },
  durationSec: 7200,
  questionCount: 1,
  questions: [{ n: 1, html: "<p>Q</p>", options: [{ key: "1", html: "a", _id: "x" }], layout: "row", marks: 1, answer: "3", explanation: "SECRET-EXPLANATION" }],
  status: "published",
};

describe("public practice payload", () => {
  it("projects away answer/explanation and maps only public fields", async () => {
    findOne.mockReturnValue({ lean: async () => doc });
    const set = await getPracticeSet(doc.slug);
    const [filter, projection] = findOne.mock.calls[0] as [Record<string, unknown>, Record<string, number>];
    expect(filter).toEqual({ slug: doc.slug, status: "published" });
    expect(Object.keys(projection).some((k) => /answer|explanation/.test(k))).toBe(false);
    const json = JSON.stringify(set);
    expect(json).not.toContain("SECRET-EXPLANATION");
    expect(json).not.toMatch(/"answer"|"explanation"/);
    expect(set?.questions[0]).toEqual({ n: 1, html: "<p>Q</p>", options: [{ key: "1", html: "a" }], layout: "row", marks: 1 });
  });

  it("refuses malformed slugs without touching the DB", async () => {
    findOne.mockClear();
    expect(await getPracticeSet("../$where")).toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });
});
