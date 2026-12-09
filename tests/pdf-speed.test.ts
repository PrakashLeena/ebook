import { beforeEach, describe, expect, it, vi } from "vitest";

// docs/19 T5: direct CDN downloads, preview keys, and the download-count beacon.
const afterTasks: (() => Promise<void>)[] = [];
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<void>) => void afterTasks.push(fn) }));
vi.mock("@/lib/db/connect", () => ({ connectDb: vi.fn(async () => ({})) }));
const Resource = { updateOne: vi.fn() };
const DownloadEvent = { create: vi.fn() };
vi.mock("@/lib/db/models", () => ({ Resource, DownloadEvent }));
vi.mock("@/lib/env.public", () => ({ publicEnv: { NEXT_PUBLIC_R2_PUBLIC_BASE_URL: "https://files.example.com", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" } }));
const rateLimit = vi.fn();
vi.mock("@/lib/security/ratelimit", () => ({ rateLimit: (n: string, id: string) => rateLimit(n, id) }));

const { POST } = await import("@/app/api/download-count/route");
const { attachmentDisposition, previewKey, previewPrefix, resourceFolders } = await import("@/lib/r2/keys");
const { directDownloadUrl } = await import("@/lib/db/queries/resources");

const ID = "0123456789abcdef01234567";
const beacon = (body: string, origin: string | null = "http://localhost:3000") =>
  new Request("http://localhost:3000/api/download-count", { method: "POST", body, headers: origin ? { Origin: origin, "Content-Type": "application/json" } : {} });

beforeEach(() => {
  vi.clearAllMocks();
  afterTasks.length = 0;
  rateLimit.mockResolvedValue({ ok: true });
  Resource.updateOne.mockResolvedValue({ matchedCount: 1 });
});

describe("download-count beacon", () => {
  it("counts a published free public file once, after the response", async () => {
    const res = await POST(beacon(JSON.stringify({ id: ID })));
    expect(res.status).toBe(204);
    for (const t of afterTasks) await t();
    const [filter, update] = Resource.updateOne.mock.calls[0]!;
    expect(filter).toMatchObject({ status: "published", isPaid: false, bucket: "public" });
    expect(update).toEqual({ $inc: { downloadCount: 1 } });
    expect(DownloadEvent.create).toHaveBeenCalledOnce();
  });

  it("ignores junk, oversize and rate-limited beacons (still 204, nothing counted)", async () => {
    for (const body of ["nope", JSON.stringify({ id: "x" }), JSON.stringify({ id: { $ne: null } }), JSON.stringify({ id: ID, extra: 1 }), "x".repeat(500)]) {
      expect((await POST(beacon(body))).status).toBe(204);
    }
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 });
    expect((await POST(beacon(JSON.stringify({ id: ID })))).status).toBe(204);
    expect(afterTasks).toHaveLength(0);
  });

  it("refuses other sites", async () => {
    expect((await POST(beacon(JSON.stringify({ id: ID }), "https://evil.example"))).status).toBe(403);
  });

  it("does not create an event for paid / missing resources", async () => {
    Resource.updateOne.mockResolvedValue({ matchedCount: 0 });
    await POST(beacon(JSON.stringify({ id: ID })));
    for (const t of afterTasks) await t();
    expect(DownloadEvent.create).not.toHaveBeenCalled();
  });
});

describe("direct download + preview keys", () => {
  it("links to the CDN only for free public files stored as attachments", () => {
    const base = { isPaid: false, bucket: "public", r2Key: "free/al/physics/ta/2026/abcd1234-full.pdf" };
    expect(directDownloadUrl({ ...base, compressStatus: "compressed" })).toBe("https://files.example.com/free/al/physics/ta/2026/abcd1234-full.pdf");
    expect(directDownloadUrl({ ...base, compressStatus: "skipped-small-gain" })).toBeTruthy();
    expect(directDownloadUrl({ ...base })).toBeUndefined(); // not re-stored with Content-Disposition yet
    expect(directDownloadUrl({ ...base, compressStatus: "failed" })).toBeUndefined();
    expect(directDownloadUrl({ ...base, isPaid: true, compressStatus: "compressed" })).toBeUndefined();
    expect(directDownloadUrl({ ...base, bucket: "private", compressStatus: "compressed" })).toBeUndefined();
  });

  it("builds preview keys under previews/{id}/{sha8}/ and refuses anything else", () => {
    const prefix = previewPrefix(ID, "f".repeat(64));
    expect(prefix).toBe(`previews/${ID}/ffffffff/`);
    expect(previewKey(prefix, 1, 1000)).toBe(`${prefix}1.webp`);
    expect(previewKey(prefix, 26, 480)).toBe(`${prefix}26-480.webp`);
    expect(() => previewKey("pages/x/", 1, 1000)).toThrow();
    expect(() => previewKey(prefix, 0, 1000)).toThrow();
    expect(resourceFolders(ID).previews).toBe(`previews/${ID}/`);
  });

  it("names downloads SL-Book_<slug>.pdf as an attachment, ASCII only", () => {
    expect(attachmentDisposition("2026-al-physics-past-paper-tamil-medium")).toBe('attachment; filename="SL-Book_2026-al-physics-past-paper-tamil-medium.pdf"');
    expect(attachmentDisposition('a"b;c/ப')).toBe('attachment; filename="SL-Book_a-b-c--.pdf"');
  });
});
