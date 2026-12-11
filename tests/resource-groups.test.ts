import { describe, expect, it } from "vitest";

import { openGroups, orderGroups, parseOpen, sortGroupRows, toggledOpen } from "@/lib/admin/resourceGroups";

const id = (n: number) => n.toString(16).padStart(24, "0");
const ids = (n: number) => Array.from({ length: n }, (_, i) => id(i + 1));

describe("resource groups (docs/20 U7)", () => {
  it("sections start expanded with ≤ 5 subjects and collapsed with more", () => {
    expect(openGroups(ids(5), null).size).toBe(5);
    expect(openGroups(ids(6), null).size).toBe(0);
  });

  it("an explicit ?open list wins and ignores unknown ids", () => {
    const all = ids(8);
    expect([...openGroups(all, [all[2]!, id(99)])]).toEqual([all[2]]);
    expect(openGroups(all, []).size).toBe(0); // everything collapsed by the user
  });

  it("parseOpen: absent = default, junk dropped, deduped", () => {
    expect(parseOpen(undefined)).toBeNull();
    expect(parseOpen("")).toEqual([]);
    expect(parseOpen(`${id(1)},nope,${id(1)},${id(2)}`)).toEqual([id(1), id(2)]);
  });

  it("toggling from the default view makes the list explicit", () => {
    const all = ids(3); // all open by default
    expect(toggledOpen(all, null, all[1]!)).toEqual([all[0], all[2]]); // collapse one
    const many = ids(7); // none open by default
    expect(toggledOpen(many, null, many[4]!)).toEqual([many[4]]);
    expect(toggledOpen(many, [many[4]!], many[4]!)).toEqual([]);
  });

  it("orders A/L, O/L, grades; then by name", () => {
    const g = orderGroups([
      { level: "grade", name: "Maths" },
      { level: "al", name: "Physics" },
      { level: "ol", name: "Science" },
      { level: "al", name: "Chemistry" },
    ]);
    expect(g.map((x) => x.name)).toEqual(["Chemistry", "Physics", "Science", "Maths"]);
  });

  it("sorts rows by year descending, then part order", () => {
    const rows = [
      { year: 2020, part: "marking-scheme", title: "b" },
      { year: 2021, part: "part-2", title: "c" },
      { year: 2020, part: "full", title: "a" },
      { year: undefined, part: "full", title: "z" },
      { year: 2021, part: "part-1", title: "d" },
    ];
    expect(sortGroupRows(rows).map((r) => `${r.year}-${r.part}`)).toEqual(["2021-part-1", "2021-part-2", "2020-full", "2020-marking-scheme", "undefined-full"]);
  });
});
