import { describe, expect, it } from "vitest";

import { paidPageKey } from "@/lib/r2/keys";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";
import { RATE_LIMITS } from "@/lib/security/ratelimit";
import { configuredOrigins } from "@/lib/security/origins";
import { libraryItemFields } from "@/lib/library/presentation";
import { libraryDetailResponseSchema, libraryItemSchema } from "@/shared/library";

describe("mobile bearer API access", () => {
  it("allows native bearer-authenticated writes without an Origin header", () => {
    const request = new Request("https://example.lk/api/library/abc/progress", {
      method: "POST",
      headers: { Authorization: "Bearer session-token" },
    });
    expect(rejectCrossSiteOrBearer(request)).toBeNull();
  });

  it("requires a real bearer-shaped credential to use the native Origin exception", () => {
    const request = new Request("https://example.lk/api/library/abc/progress", {
      method: "POST",
      headers: { Authorization: "Basic not-a-session-token" },
    });
    expect(rejectCrossSiteOrBearer(request)?.status).toBe(403);
  });

  it("adds only the configured mobile app scheme and Expo development schemes", () => {
    expect(configuredOrigins({ NEXT_PUBLIC_SITE_URL: "https://example.lk", AUTH_MOBILE_ORIGIN: "ebook://" }, true)).toEqual([
      "https://example.lk",
      "ebook://",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "exp://",
      "exp://**",
    ]);
  });
});

describe("paid page authorization settings", () => {
  it("uses a controlled key path for width variants and rejects path injection", () => {
    expect(paidPageKey("pages/0123456789abcdef01234567/abcdef01/", 3, 800)).toBe(
      "pages/0123456789abcdef01234567/abcdef01/3-800.webp",
    );
    expect(() => paidPageKey("pages/../", 3, 800)).toThrow("bad page prefix");
    expect(() => paidPageKey("pages/0123456789abcdef01234567/abcdef01/", 0, 800)).toThrow("bad page number");
  });

  describe("library item API fields", () => {
    it("returns mobile-schema-compatible title maps and bounded reading progress", () => {
      const item = libraryItemFields({
        id: "0123456789abcdef01234567",
        medium: "ta",
        title: { en: "Physics", si: "භෞතික විද්‍යාව", ta: "இயற்பியல்" },
        customTitle: { ta: "மேம்பட்ட இயற்பியல்" },
        pageCount: 20,
        lastReadPage: 25,
      });
      expect(item).toMatchObject({
        resourceId: "0123456789abcdef01234567",
        medium: "ta",
        title: { en: "Physics", si: "භෞතික විද්‍යාව", ta: "இயற்பியல்" },
        customTitle: { ta: "மேம்பட்ட இயற்பியல்" },
        pageCount: 20,
        lastReadPage: 20,
      });
      expect(libraryItemSchema.parse(item)).toEqual(item);
      expect(
        libraryDetailResponseSchema.parse({
          item: { ...item, orderId: "EB-1234567890abcdef", watermark: { name: "Reader", email: "reader@example.lk" } },
        }).item.resourceId,
      ).toBe(item.resourceId);
    });

    it("never exposes a zero-page item or an invalid resume page", () => {
      const item = libraryItemFields({
        id: "0123456789abcdef01234567",
        medium: "en",
        title: { en: "Physics" },
        pageCount: 0,
        lastReadPage: 0,
      });
      expect(item.pageCount).toBeGreaterThan(0);
      expect(item.lastReadPage).toBeGreaterThan(0);
    });
  });

  it("applies both short and daily limits by student and IP", () => {
    expect(RATE_LIMITS.libraryPageUser5m).toEqual([{ limit: 60, window: "5 m" }]);
    expect(RATE_LIMITS.libraryPageIp5m).toEqual([{ limit: 60, window: "5 m" }]);
    expect(RATE_LIMITS.libraryPageUserDay).toEqual([{ limit: 600, window: "1 d" }]);
    expect(RATE_LIMITS.libraryPageIpDay).toEqual([{ limit: 600, window: "1 d" }]);
  });
});
