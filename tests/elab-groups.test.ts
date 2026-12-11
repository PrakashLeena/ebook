import { describe, expect, it } from "vitest";

import { groupElabFiles, groupProblems } from "@/lib/admin/elabGroups";

const f = (name: string, size = 1000) => ({ name, size });

describe("groupElabFiles (docs/20 U3)", () => {
  it("X.html + X (mobile).html + X.m4a form one chalkboard group", () => {
    const { groups, rejected } = groupElabFiles([f("Physics 2021.html"), f("Physics 2021 (mobile).html"), f("Physics 2021.m4a")]);
    expect(rejected).toEqual([]);
    expect(groups).toHaveLength(1);
    const g = groups[0]!;
    expect(g.html?.name).toBe("Physics 2021.html");
    expect(g.mobile?.name).toBe("Physics 2021 (mobile).html");
    expect(g.audio?.name).toBe("Physics 2021.m4a");
    expect(g.format).toBe("html-video");
    expect(g.year).toBe(2021);
    expect(groupProblems(g, g.format!)).toEqual([]);
  });

  it("an HTML on its own is notes; a PDF is its own pdf group", () => {
    const { groups } = groupElabFiles([f("notes 2019.html"), f("book 2018.pdf")]);
    expect(groups.map((g) => [g.base, g.format])).toEqual([
      ["notes 2019", "html-notes"],
      ["book 2018", "pdf"],
    ]);
  });

  it("same base name as a PDF and an HTML makes two groups, not one", () => {
    const { groups } = groupElabFiles([f("x 2020.pdf"), f("x 2020.html")]);
    expect(groups.map((g) => g.format).sort()).toEqual(["html-notes", "pdf"]);
  });

  it("accepts -mobile / _mobile suffixes and .htm / .mp3 / .ogg, case-insensitive", () => {
    const { groups } = groupElabFiles([f("A.HTM"), f("A_mobile.htm"), f("A.OGG"), f("b.html"), f("b-Mobile.html"), f("b.mp3")]);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.html && g.mobile && g.audio && g.format === "html-video")).toBe(true);
  });

  it("rejects other file types and flags orphans", () => {
    const { groups, rejected } = groupElabFiles([f("a.zip"), f("lonely.m4a"), f("only (mobile).html")]);
    expect(rejected.map((r) => r.name)).toEqual(["a.zip"]);
    const audio = groups.find((g) => g.base === "lonely")!;
    expect(groupProblems(audio, "html-video").join(" ")).toMatch(/HTML/);
    const mob = groups.find((g) => g.base === "only")!;
    expect(groupProblems(mob, "html-notes").join(" ")).toMatch(/desktop/i);
  });

  it("changing the format re-validates: video needs audio, notes allow neither audio nor mobile", () => {
    const g = groupElabFiles([f("n.html")]).groups[0]!;
    expect(groupProblems(g, "html-video").join(" ")).toMatch(/audio/i);
    const v = groupElabFiles([f("v.html"), f("v.m4a")]).groups[0]!;
    expect(groupProblems(v, "html-notes").join(" ")).toMatch(/audio/i);
    expect(groupProblems(v, "pdf").join(" ")).toMatch(/PDF/);
  });

  it("enforces size limits: HTML 2 MB, audio 200 MB", () => {
    const g = groupElabFiles([f("big.html", 3 * 1024 * 1024), f("big.m4a", 201 * 1024 * 1024)]).groups[0]!;
    const p = groupProblems(g, "html-video").join(" ");
    expect(p).toMatch(/2 MB/);
    expect(p).toMatch(/200 MB/);
  });
});
