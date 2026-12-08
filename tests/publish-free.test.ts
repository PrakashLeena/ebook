import { createHash } from "node:crypto";

import { PDFDocument, StandardFonts } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** docs/18 S2 — free PDF publish: original kept private, branded copy public under its own hash. */

const ID = "64b7f0c2a1b2c3d4e5f60718";
const store = new Map<string, Uint8Array>();
const k = (b: string, key: string) => `${b}:${key}`;

vi.mock("@/lib/r2/objects", () => ({
  IMMUTABLE_CACHE: "public, max-age=31536000, immutable",
  headObject: async (b: string, key: string) => (store.has(k(b, key)) ? { size: store.get(k(b, key))!.byteLength } : null),
  getObjectBytes: async (b: string, key: string) => store.get(k(b, key))!,
  putObject: vi.fn(async (b: string, key: string, body: Uint8Array) => void store.set(k(b, key), body)),
  copyObject: vi.fn(async (from: { bucket: string; key: string }, to: { bucket: string; key: string }) => void store.set(k(to.bucket, to.key), store.get(k(from.bucket, from.key))!)),
}));
vi.mock("@/lib/env.public", () => ({ publicEnv: { NEXT_PUBLIC_SITE_URL: "https://www.slbook.website" } }));

const { brandMeta, paperLink, publishFreePdf } = await import("@/lib/pdf/publishFree");

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const title = { en: "2021 A/L Physics Past Paper (Tamil)", ta: "2021 A/L பௌதிகவியல்", si: "2021 A/L භෞතික විද්‍යාව" };
const meta = () => brandMeta({ title, medium: "ta", subject: { en: "Physics", ta: "பௌதிகவியல்", si: "භෞතික විද්‍යාව" }, year: 2021, part: "full" });

async function pdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage().drawText("Q1", { x: 50, y: 700, font, size: 12 });
  return doc.save();
}

beforeEach(() => store.clear());

describe("publishFreePdf", () => {
  it("keeps the original private, serves the branded file at a key built from the branded hash", async () => {
    const original = await pdf();
    store.set(k("private", "uploads/landing.pdf"), original);
    const out = await publishFreePdf({
      id: ID,
      source: { bucket: "private", key: "uploads/landing.pdf" },
      keyFor: (s) => `free/al/physics/ta/2021/${s.slice(0, 8)}-full.pdf`,
      medium: "ta",
      slug: "2021-al-physics-past-paper-tamil",
      meta: meta(),
    });
    expect(out.brandStatus).toBe("branded");
    expect(out.originalSha256).toBe(sha(original));
    expect(out.originalKey).toBe(`originals/${ID}/${sha(original).slice(0, 8)}.pdf`);
    expect(store.get(k("private", out.originalKey))).toEqual(original);
    const served = store.get(k("public", out.key))!;
    expect(sha(served)).toBe(out.sha256);
    expect(out.sha256).not.toBe(out.originalSha256);
    expect(out.key).toBe(`free/al/physics/ta/2021/${out.sha256.slice(0, 8)}-full.pdf`);
    expect(out.size).toBe(served.byteLength);
    expect((await PDFDocument.load(served)).getPageCount()).toBe(1);
    expect(out.warning).toBeUndefined();
  });

  it("an unreadable PDF is published as uploaded, with a warning for the admin", async () => {
    const bad = new TextEncoder().encode("%PDF-1.4 broken");
    store.set(k("private", `originals/${ID}/${sha(bad).slice(0, 8)}.pdf`), bad);
    const out = await publishFreePdf({
      id: ID,
      source: { bucket: "private", key: `originals/${ID}/${sha(bad).slice(0, 8)}.pdf` },
      keyFor: (s) => `free/x/${s.slice(0, 8)}-full.pdf`,
      medium: "ta",
      slug: "x",
      meta: meta(),
    });
    expect(out.brandStatus).toMatch(/^skipped-/);
    expect(out.sha256).toBe(sha(bad));
    expect(out.warning).toMatch(/could not/);
    expect(store.get(k("public", out.key))).toEqual(bad);
  });

  it("links to the paper page and uses the medium's title as PDF title", () => {
    expect(paperLink("ta", "2021-al-physics-past-paper-tamil")).toBe("https://www.slbook.website/ta/paper/2021-al-physics-past-paper-tamil");
    expect(meta()).toMatchObject({ title: title.ta, subject: title.en, author: "SL Book", creator: "www.slbook.website" });
    expect(meta().keywords).toEqual(expect.arrayContaining(["Physics", "பௌதிகவியல்", "2021", "past paper"]));
  });
});
