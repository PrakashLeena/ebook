import { describe, expect, it } from "vitest";

import { decidePreloader, preloaderInlineScript, type PreloaderInput } from "@/shared/preloader";

const first: PreloaderInput = { path: "/", seen: false, reducedMotion: false, saveData: false, effectiveType: "4g" };

describe("decidePreloader (docs/12 §1.2, docs/13 A2)", () => {
  it("shows the video on the first-ever visit to a home entry page", () => {
    for (const path of ["/", "/ta", "/en", "/si"]) expect(decidePreloader({ ...first, path }), path).toBe("video");
    expect(decidePreloader({ ...first, effectiveType: "" })).toBe("video");
  });

  it("never once seen in this browser (or with no usable storage)", () => {
    expect(decidePreloader({ ...first, seen: true })).toBe("none");
    expect(decidePreloader({ ...first, seen: true, reducedMotion: true })).toBe("none");
  });

  it("poster only under reduced motion", () => {
    expect(decidePreloader({ ...first, reducedMotion: true })).toBe("poster");
  });

  it("skips on Save-Data and 2G", () => {
    expect(decidePreloader({ ...first, saveData: true })).toBe("none");
    expect(decidePreloader({ ...first, effectiveType: "2g" })).toBe("none");
    expect(decidePreloader({ ...first, effectiveType: "slow-2g" })).toBe("none");
    expect(decidePreloader({ ...first, effectiveType: "3g" })).toBe("video");
  });

  it("never on a deep link: any page other than / and /{ta,en,si}", () => {
    for (const path of [
      "/ta/al",
      "/ta/al/bio-maths",
      "/en/books",
      "/en/books/some-book",
      "/si/paper/2021-al-physics",
      "/en/terms",
      "/en/checkout/abc",
      "/en/login",
      "/admin",
      "/api/health",
      "/fr",
      "/english",
      "/ta/x",
    ]) {
      expect(decidePreloader({ ...first, path }), path).toBe("none");
      expect(decidePreloader({ ...first, path, reducedMotion: true }), path).toBe("none");
    }
  });
});

describe("preloaderInlineScript", () => {
  it("is valid standalone JavaScript embedding the same decision", () => {
    const script = preloaderInlineScript("Skip </script> ›");
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('"slb_pl_seen"');
    expect(script).toContain("localStorage");
    expect(script).toMatch(/--preloader-bg",\s*"#[0-9a-f]{6}"/);
    expect(script).toMatch(/--preloader-lift",\s*"1\.\d+"/);
    expect(script).not.toContain("</script>"); // label cannot close the inline <script>
    expect(script).not.toMatch(/\bimport\b|\brequire\(/);
  });
});
