import { describe, expect, it } from "vitest";

import { groupYearCards, partRank } from "@/shared/yearCards";

const r = (year: number | undefined, part: string, id = `${year}-${part}`) => ({ id, year, part });

describe("groupYearCards (docs/20 U2)", () => {
  it("one card per year, newest first, with paper before scheme", () => {
    const rows = [r(2023, "marking-scheme"), r(2024, "marking-scheme"), r(2023, "full"), r(2024, "full"), r(2022, "full")];
    const g = groupYearCards(rows);
    expect(g.map((x) => x.year)).toEqual([2024, 2023, 2022]);
    expect(g[0]!.rows.map((x) => x.part)).toEqual(["full", "marking-scheme"]);
    expect(g[1]!.rows.map((x) => x.part)).toEqual(["full", "marking-scheme"]);
  });

  it("orders full / part-1 / part-2 / part-3, then marking-scheme, then answers", () => {
    const g = groupYearCards([r(2020, "answers"), r(2020, "marking-scheme"), r(2020, "part-2"), r(2020, "part-1"), r(2020, "part-3"), r(2020, "full")]);
    expect(g[0]!.rows.map((x) => x.part)).toEqual(["full", "part-1", "part-2", "part-3", "marking-scheme", "answers"]);
  });

  it("a paper without a scheme shows only the paper; a scheme without a paper still gets its card", () => {
    const g = groupYearCards([r(2021, "full"), r(2019, "marking-scheme")]);
    expect(g.map((x) => [x.year, x.rows.length])).toEqual([[2021, 1], [2019, 1]]);
  });

  it("undated rows go last and the order of equal parts is stable", () => {
    const g = groupYearCards([r(undefined, "full"), r(2018, "full", "b"), r(2018, "full", "a")]);
    expect(g.map((x) => x.year)).toEqual([2018, undefined]);
    expect(g[0]!.rows.map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("unknown parts sort after the known ones", () => {
    expect(partRank("weird")).toBeGreaterThan(partRank("answers"));
  });
});
