import { describe, expect, it } from "vitest";

import { adminLoginPath, safeAdminNext } from "@/lib/auth/redirect";
import { decide, isReservedPath } from "@/lib/security/proxy-rules";

describe("isReservedPath — never rewritten to the 404 page", () => {
  const reserved = [
    "/api/auth/get-session",
    "/api/download/abc",
    "/admin",
    "/admin/resources",
    "/_next/static/chunks/main.js",
    "/_next/image",
    "/sitemap.xml",
    "/sitemap/0.xml",
    "/sitemap/ta",
    "/robots.txt",
    "/manifest.webmanifest",
    "/favicon.ico",
    "/icon",
    "/icon.png",
    "/icon0.svg",
    "/apple-icon",
    "/apple-icon.png",
    "/opengraph-image",
    "/opengraph-image.png",
    "/twitter-image",
    "/twitter-image.jpg",
    "/icons/logo.svg",
    "/icons/192",
    "/og/default.png",
    "/og/anything",
    "/some-file.pdf",
    "/ta/al/bio-maths/physics/opengraph-image",
  ];
  it.each(reserved)("%s", (path) => {
    expect(isReservedPath(path) || decide(path).kind === "next").toBe(true);
    expect(decide(path).kind).not.toBe("not-found");
  });

  it("treats real pages as not reserved", () => {
    for (const path of ["/ta", "/en/al/tech", "/si/grade/7/maths"]) expect(isReservedPath(path)).toBe(false);
  });
});

describe("decide", () => {
  it("rewrites unknown first segments to the branded 404", () => {
    for (const path of ["/xx", "/zz/al", "/tamil", "/TA", "/ta-lk/al"]) expect(decide(path).kind).toBe("not-found");
  });

  it("passes through home and language pages", () => {
    for (const path of ["/", "/ta", "/en/al/bio-maths/physics", "/si/grade/7/maths", "/ta/contact"]) {
      expect(decide(path).kind).toBe("next");
    }
  });

  it("marks a subject's Elaborations section as a student page, keeping only validated query params", () => {
    for (const path of ["/ta/al/bio-maths/physics/elaborations", "/en/ol/maths/elaborations", "/si/grade/7/maths/elaborations"]) {
      expect(decide(path)).toEqual({ kind: "student-page", lang: path.slice(1, 3), next: path });
    }
    expect(decide("/ta/al/bio-maths/physics/elaborations", "?type=video&year=2021&evil=1")).toMatchObject({
      kind: "student-page",
      next: "/ta/al/bio-maths/physics/elaborations?type=video&year=2021",
    });
    expect(decide("/ta/al/bio-maths/physics/elaborations", "?type=x&year=abc")).toMatchObject({ next: "/ta/al/bio-maths/physics/elaborations" });
  });

  it("gates the medium-wide Elaborations hub (docs/16 N2), keeping ?type=video", () => {
    expect(decide("/si/elaborations")).toEqual({ kind: "student-page", lang: "si", next: "/si/elaborations" });
    expect(decide("/ta/elaborations", "?type=video&x=1")).toEqual({ kind: "student-page", lang: "ta", next: "/ta/elaborations?type=video" });
    expect(decide("/ta/elaborations/extra").kind).not.toBe("student-page");
    // docs/20 U5: an explicit type=notes survives the sign-in redirect (it used to be dropped).
    expect(decide("/ta/elaborations", "?type=notes")).toEqual({ kind: "student-page", lang: "ta", next: "/ta/elaborations?type=notes" });
    expect(decide("/en/al/bio-maths/physics/elaborations", "?type=notes&year=2021")).toMatchObject({ next: "/en/al/bio-maths/physics/elaborations?type=notes&year=2021" });
  });

  it("does not gate the teaser, papers or shallow look-alikes", () => {
    for (const path of ["/ta/elaboration/some-slug", "/ta/al/bio-maths/physics", "/ta/al/elaborations", "/ta/al/bio-maths/physics/x/elaborations"]) {
      expect(decide(path).kind).not.toBe("student-page");
    }
  });

  it("gates admin pages and admin APIs", () => {
    expect(decide("/admin").kind).toBe("admin-page");
    expect(decide("/admin/users").kind).toBe("admin-page");
    expect(decide("/api/admin/upload-url").kind).toBe("admin-api");
    expect(decide("/api/download/123").kind).toBe("next");
  });

  it("never gates public pages — buyers don't log in (checkout, return, download, resend-link)", () => {
    for (const path of [
      "/ta/checkout/64b7f0c2a1b2c3d4e5f60718",
      "/si/payment/return",
      "/en/download/EB-abcdefgh12345678",
      "/ta/resend-link",
      "/api/checkout",
      "/api/orders/EB-abcdefgh12345678/download",
      "/api/resend-link",
    ]) {
      expect(decide(path).kind).toBe("next");
    }
  });

  it("login is an ordinary language page; /[lang]/account is the student account page (gated, docs/16 F4)", () => {
    expect(decide("/en/login").kind).toBe("next");
    expect(decide("/si/account")).toEqual({ kind: "student-page", lang: "si", next: "/si/account" });
  });

  it("lets /admin/login through without a cookie (no redirect loop)", () => {
    expect(decide("/admin/login")).toEqual({ kind: "admin-login" });
    expect(decide("/admin/login/")).toEqual({ kind: "admin-login" });
    expect(decide("/admin/orders").kind).toBe("admin-page");
  });

  it("builds an encoded /admin/login redirect that only ever returns to /admin", () => {
    expect(adminLoginPath("/admin/orders?id=EB-1")).toBe("/admin/login?next=%2Fadmin%2Forders%3Fid%3DEB-1");
    expect(adminLoginPath("/admin", true)).toBe("/admin/login?next=%2Fadmin&reauth=1");
    expect(safeAdminNext("/ta/checkout/abc")).toBe("/admin");
    expect(safeAdminNext("/administrator")).toBe("/admin");
    expect(safeAdminNext("/admin/login?next=/admin")).toBe("/admin");
    expect(safeAdminNext("//evil.com/admin")).toBe("/admin");
  });

  it("gates the student area (library, saved, viewer, account) with a cookie check (docs/16 F4)", () => {
    const id = "0123456789abcdef01234567";
    for (const path of ["/ta/library", "/si/library/saved", `/en/library/${id}`, `/ta/library/elaboration/${id}`, "/ta/account"]) {
      expect(decide(path)).toEqual({ kind: "student-page", lang: path.split("/")[1], next: path });
    }
    for (const path of ["/ta/library/x", "/ta/account/x", "/ta/library/elaboration/x", "/ta/librarys"]) {
      expect(decide(path).kind).not.toBe("student-page");
    }
  });
});
