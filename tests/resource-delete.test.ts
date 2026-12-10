import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * docs/18 S1 — hard delete of past papers: dependency refusal, every R2 object removed (mocked
 * R2), DB cleanup + tombstone, 410 for the old slug, audit rows, and the storage-failure path.
 */

const ID = "64b7f0c2a1b2c3d4e5f60718";
const SUBJECT = "64b7f0c2a1b2c3d4e5f60001";

/** Chainable fake query: .lean() / .limit() / .sort() → itself, awaitable. */
const q = <T,>(value: T) => {
  const chain = {
    lean: () => chain,
    limit: () => chain,
    sort: () => chain,
    then: (res: (v: T) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(value).then(res, rej),
  };
  return chain;
};

let doc: Record<string, unknown> | null;
let relatedElabs: { _id: Types.ObjectId; title: { en: string } }[];
let orderCount: number;
let entitlementCount: number;
let tombstones: { slug: string; previousSlugs?: string[] }[];
let archived: { slug: string; previousSlugs?: string[] }[];
let liveReusing: { slug: string; previousSlugs?: string[] }[];

const Resource = {
  findById: vi.fn(() => q(doc)),
  find: vi.fn((filter: Record<string, unknown>) => {
    if ("relatedPaperIds" in filter) return q(relatedElabs);
    if (filter.status === "archived") return q(archived);
    if ("$or" in filter) return q(liveReusing);
    return q(doc ? [doc] : []);
  }),
  updateOne: vi.fn(async () => ({})),
  deleteOne: vi.fn(async () => ({})),
};
const ResourceTombstone = { updateOne: vi.fn(async () => ({})), find: vi.fn(() => q(tombstones)) };
const Order = { countDocuments: vi.fn(async () => orderCount) };
const Entitlement = { countDocuments: vi.fn(async () => entitlementCount), deleteMany: vi.fn(async () => ({})) };
const SavedItem = { deleteMany: vi.fn(async () => ({})) };
const ReadingProgress = { deleteMany: vi.fn(async () => ({})) };
const DownloadEvent = { deleteMany: vi.fn(async () => ({})) };

vi.mock("@/lib/db/connect", () => ({ connectDb: vi.fn(async () => ({})) }));
vi.mock("@/lib/db/models", () => ({ Resource, ResourceTombstone, Order, Entitlement, SavedItem, ReadingProgress, DownloadEvent }));

const listKeys = vi.fn(async (_b: string, prefix: string) => (prefix.startsWith("pages/") ? [`${prefix}abcd1234/1-800.webp`, `${prefix}abcd1234/1-1400.webp`] : []));
const deleteKeys = vi.fn(async (bucket: string, keys: string[]): Promise<void> => void [bucket, keys]);
vi.mock("@/lib/r2/objects", () => ({ listKeys: (b: string, p: string) => listKeys(b, p), deleteKeys: (b: string, k: string[]) => deleteKeys(b, k) }));

const bundlesContaining = vi.fn(async () => [{ hash: "h".repeat(64), key: `bundles/${"h".repeat(64)}.zip` }]);
const forgetBundles = vi.fn(async (hashes: string[]): Promise<void> => void hashes);
vi.mock("@/lib/zip/bundles", () => ({ bundlesContaining: () => bundlesContaining(), forgetBundles: (h: string[]) => forgetBundles(h) }));

const audit = vi.fn(async (entry: unknown) => Boolean(entry));
vi.mock("@/lib/security/audit", () => ({ audit: (e: unknown) => audit(e) }));

const revalidateResources = vi.fn((...ids: unknown[]) => void ids);
const revalidateResourcePages = vi.fn(async (changes: unknown) => ({ skipped: Boolean(changes) }));
vi.mock("@/lib/admin/revalidate", () => ({
  revalidateResources: (...a: unknown[]) => revalidateResources(...a),
  revalidateResourcePages: (c: unknown) => revalidateResourcePages(c),
}));

const { hardDeleteResource, hardDeleteResources, planDeletion } = await import("@/lib/admin/deleteResource");
const { AdminError } = await import("@/lib/admin/resources");
const gone = await import("@/lib/seo/gone");

const actor = { id: "64b7f0c2a1b2c3d4e5f6aaaa", ipHash: "ip", ua: "test" };

beforeEach(() => {
  vi.clearAllMocks();
  doc = {
    _id: new Types.ObjectId(ID),
    title: { en: "2021 A/L Physics Past Paper (Tamil)" },
    slug: "2021-al-physics-past-paper-tamil",
    previousSlugs: ["old-physics-2021"],
    medium: "ta",
    year: 2021,
    status: "published",
    sizeBytes: 2_000_000,
    bucket: "public",
    r2Key: "free/al/physics/ta/2021/abcd1234-full.pdf",
    thumbKey: `thumbs/${ID}-abcd1234.webp`,
    subjectId: new Types.ObjectId(SUBJECT),
    isPaid: false,
    format: "pdf",
  };
  relatedElabs = [];
  orderCount = 0;
  entitlementCount = 0;
  tombstones = [];
  archived = [];
  liveReusing = [];
  gone.resetGoneSlugs();
});

describe("hard delete — dependencies", () => {
  it("refuses (409) while an elaboration links to the paper, and lists it", async () => {
    relatedElabs = [{ _id: new Types.ObjectId(), title: { en: "2021 Physics Elaboration" } }];
    const err = await hardDeleteResource(ID, actor).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdminError);
    expect((err as InstanceType<typeof AdminError>).status).toBe(409);
    expect((err as Error).message).toContain("2021 Physics Elaboration");
    expect(Resource.updateOne).not.toHaveBeenCalled();
    expect(deleteKeys).not.toHaveBeenCalled();
    expect(Resource.deleteOne).not.toHaveBeenCalled();
  });

  it("refuses while a paid/pending order or an active entitlement includes it (docs/19 T4)", async () => {
    orderCount = 2;
    entitlementCount = 1;
    await expect(hardDeleteResource(ID, actor)).rejects.toThrow(/2 paid\/pending order\(s\).*1 active student entitlement/);
    expect(deleteKeys).not.toHaveBeenCalled();
    // Only live sales block: refunded / cancelled orders and revoked access don't.
    const orderFilter = (Order.countDocuments.mock.calls.at(-1) as unknown[] | undefined)?.[0] as { status?: unknown } | undefined;
    expect(JSON.parse(JSON.stringify(orderFilter?.status))).toEqual({ $in: ["PAID", "PENDING"] });
    expect(Entitlement.countDocuments).toHaveBeenCalledWith(expect.objectContaining({ revoked: false }));
  });

  it("bulk: blocked items are reported and skipped, the rest still go", async () => {
    orderCount = 1;
    const { results } = await hardDeleteResources([ID], actor);
    expect(results[0]).toMatchObject({ ok: false });
    expect(Resource.deleteOne).not.toHaveBeenCalled();
  });

  it("the plan lists what goes and what blocks — without changing anything", async () => {
    const [item] = await planDeletion([ID]);
    expect(item.removes.join("\n")).toMatch(/public file/);
    expect(item.removes.join("\n")).toMatch(/1 cached ZIP bundle/);
    expect(item.blockers).toEqual({ elaborations: [], orders: 0, entitlements: 0 });
    expect(Resource.updateOne).not.toHaveBeenCalled();
    expect(deleteKeys).not.toHaveBeenCalled();
  });
});

describe("hard delete — success", () => {
  it("deletes every object, the record, user data; writes a tombstone and an audit row", async () => {
    const out = await hardDeleteResource(ID, actor);
    expect(out).toMatchObject({ ok: true });

    // archived + in-progress marker first (off the site, retryable)
    expect(Resource.updateOne).toHaveBeenCalledWith(
      { _id: doc!._id },
      { $set: expect.objectContaining({ status: "archived", deleteError: expect.stringMatching(/did not finish/) }) },
    );
    // R2: file + thumbnail (public); rendered pages + bundle (private); folders listed
    expect(deleteKeys).toHaveBeenCalledWith("public", ["free/al/physics/ta/2021/abcd1234-full.pdf", `thumbs/${ID}-abcd1234.webp`]);
    const priv = deleteKeys.mock.calls.find((c) => c[0] === "private")![1];
    expect(priv).toEqual(expect.arrayContaining([`pages/${ID}/abcd1234/1-800.webp`, `bundles/${"h".repeat(64)}.zip`]));
    expect(listKeys.mock.calls.map((c) => c[1])).toEqual(expect.arrayContaining([`pages/${ID}/`, `elab/${ID}/`, `originals/${ID}/`]));
    expect(forgetBundles).toHaveBeenCalledWith(["h".repeat(64)]);

    // DB
    expect(Resource.deleteOne).toHaveBeenCalledWith({ _id: doc!._id });
    expect(SavedItem.deleteMany).toHaveBeenCalledWith({ resourceId: doc!._id });
    expect(ReadingProgress.deleteMany).toHaveBeenCalledWith({ resourceId: doc!._id });
    expect(ResourceTombstone.updateOne).toHaveBeenCalledWith(
      { resourceId: doc!._id },
      { $set: expect.objectContaining({ slug: "2021-al-physics-past-paper-tamil", previousSlugs: ["old-physics-2021"] }) },
      { upsert: true },
    );

    // audit + caches + IndexNow (published → gone)
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "resource.delete", targetId: ID, actorId: actor.id }));
    expect(revalidateResources).toHaveBeenCalledWith(SUBJECT);
    expect(revalidateResourcePages).toHaveBeenCalledWith([
      expect.objectContaining({ before: expect.objectContaining({ status: "published" }), after: expect.objectContaining({ status: "archived" }) }),
    ]);
  });

  it("storage failure keeps the record archived with deleteError (no orphans, retryable)", async () => {
    deleteKeys.mockRejectedValueOnce(new Error("R2 down"));
    const out = await hardDeleteResource(ID, actor);
    expect(out).toMatchObject({ ok: false, error: expect.stringMatching(/R2 down/) });
    expect(Resource.deleteOne).not.toHaveBeenCalled();
    expect(ResourceTombstone.updateOne).not.toHaveBeenCalled();
    expect(Resource.updateOne).toHaveBeenLastCalledWith({ _id: doc!._id }, { $set: expect.objectContaining({ deleteError: expect.stringMatching(/R2 down/) }) });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "resource.delete-failed" }));
  });

  it("404 for an unknown id", async () => {
    doc = null;
    await expect(hardDeleteResource(ID, actor)).rejects.toMatchObject({ status: 404 });
  });
});

describe("410 Gone for deleted slugs", () => {
  it("tombstoned slugs (current + previous) are gone", async () => {
    tombstones = [{ slug: "2021-al-physics-past-paper-tamil", previousSlugs: ["old-physics-2021"] }];
    expect(await gone.isGoneSlug("2021-al-physics-past-paper-tamil")).toBe(true);
    expect(await gone.isGoneSlug("old-physics-2021")).toBe(true);
    expect(await gone.isGoneSlug("2022-al-physics-past-paper-tamil")).toBe(false);
  });

  it("a re-uploaded paper that takes the slug again is live, not gone", async () => {
    tombstones = [{ slug: "2021-al-physics-past-paper-tamil" }];
    liveReusing = [{ slug: "2021-al-physics-past-paper-tamil" }];
    expect(await gone.isGoneSlug("2021-al-physics-past-paper-tamil")).toBe(false);
  });
});
