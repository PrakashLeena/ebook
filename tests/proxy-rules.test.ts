import { describe, expect, it } from "vitest";

import { decide, isReservedPath, loginRedirectPath } from "@/lib/security/proxy-rules";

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
    for (const path of ["/", "/ta", "/en/al/bio-maths/physics", "/si/grade/7/maths", "/en/login", "/ta/contact"]) {
      expect(decide(path).kind).toBe("next");
    }
  });

  it("gates admin pages and admin APIs", () => {
    expect(decide("/admin").kind).toBe("admin-page");
    expect(decide("/admin/users").kind).toBe("admin-page");
    expect(decide("/api/admin/upload-url").kind).toBe("admin-api");
    expect(decide("/api/download/123").kind).toBe("next");
  });

  it("gates account and checkout pages per language", () => {
    expect(decide("/si/account")).toEqual({ kind: "user-page", lang: "si" });
    expect(decide("/ta/checkout/abc")).toEqual({ kind: "user-page", lang: "ta" });
  });

  it("builds an encoded login redirect", () => {
    expect(loginRedirectPath("ta", "/ta/checkout/abc?x=1")).toBe("/ta/login?next=%2Fta%2Fcheckout%2Fabc%3Fx%3D1");
  });
});
