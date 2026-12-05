import { describe, expect, it } from "vitest";

import { decidePreloader, preloaderInlineScript, type PreloaderInput } from "@/shared/preloader";

const first: PreloaderInput = { path: "/", seen: false, reducedMotion: false, saveData: false, effectiveType: "4g" };

describe("decidePreloader (docs/12 §1.2)", () => {
  it("shows the video on the first full load of a session", () => {
    expect(decidePreloader(first)).toBe("video");
    expect(decidePreloader({ ...first, path: "/ta/al/bio-maths" })).toBe("video");
    expect(decidePreloader({ ...first, effectiveType: "" })).toBe("video");
  });

  it("never again in the same session", () => {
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

  it("never on admin, API, Library reader, checkout, payment or sign-in pages", () => {
    for (const path of ["/admin", "/admin/resources", "/api/me/owned", "/en/library/abc", "/ta/checkout/abc", "/si/payment/return", "/en/login", "/ta/account"]) {
      expect(decidePreloader({ ...first, path }), path).toBe("none");
    }
    // Similar-looking public routes still get it.
    for (const path of ["/administrator", "/en/books", "/en/paymentinfo"]) {
      expect(decidePreloader({ ...first, path }), path).toBe("video");
    }
  });
});

describe("preloaderInlineScript", () => {
  it("is valid standalone JavaScript embedding the same decision", () => {
    const script = preloaderInlineScript("Skip </script> ›");
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('"slb_pl"');
    expect(script).not.toContain("</script>"); // label cannot close the inline <script>
    expect(script).not.toMatch(/\bimport\b|\brequire\(/);
  });
});
