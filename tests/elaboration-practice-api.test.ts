import { readFileSync } from "node:fs";
import { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import { POST as toggle } from "@/app/api/admin/elaborations/[id]/practice/route";
import { POST as upload } from "@/app/api/admin/mcq/route";
import { McqSet } from "@/lib/db/models/McqSet";
import { standardizedPaper } from "./fixtures/mcq/standardized";

vi.mock("@/lib/auth/session", () => ({ requireAdmin: async () => ({ id: "admin" }) }));
vi.mock("@/lib/security/ratelimit", () => ({ rateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/security/origin", () => ({ rejectCrossSite: () => null }));
vi.mock("@/lib/security/ip", () => ({ clientIp: vi.fn(), hashIp: vi.fn() }));
vi.mock("@/lib/security/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/seo/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/lib/admin/resources", () => ({ AdminError: class extends Error {} }));
vi.mock("@/lib/env.public", () => ({ publicEnv: {} }));
vi.mock("@/lib/r2/objects", () => ({ listKeys: async () => [] }));
vi.mock("@/lib/db/connect", () => ({ connectDb: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

const id = new Types.ObjectId().toString();
const paper = {
  _id: new Types.ObjectId(id), level: "al", subjectId: new Types.ObjectId(),
  medium: "ta", year: 2024, title: { en: "Physics", ta: "பௌதிகவியல்", si: "භෞතික විද්‍යාව" },
};
let saved: InstanceType<typeof McqSet> | undefined;
const lean = (value: unknown) => ({ lean: async () => value });
vi.mock("@/lib/db/models", () => ({
  Category: { findOne: () => lean({ _id: "elaborations" }) },
  Resource: { findOne: () => lean(paper) },
  Subject: { findById: () => lean({ slug: "physics" }) },
  McqSet: {
    exists: async () => false,
    findOne: () => lean(saved),
    findById: () => lean(saved),
    replaceOne: async (_query: unknown, doc: object) => {
      saved = new McqSet(doc);
      await saved.validate();
    },
    updateOne: async (_query: unknown, update: object) => Object.assign(saved!, update),
  },
}));

it("previews, saves, publishes, syncs and repeats the toggle without conflicts", async () => {
  const source = process.env.MCQ_TEST_HTML ? readFileSync(process.env.MCQ_TEST_HTML, "utf8") : standardizedPaper;
  const input = { format: "html", source };
  const post = (body: object) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });
  const ctx = { params: Promise.resolve({ id }) };
  const result = await upload(post({ ...input, paperId: id, dryRun: true }), {});
  const { preview } = await result.json();
  expect(preview.questions).toHaveLength(50);
  expect(preview.canPublish).toBe(true);
  if (!process.env.MCQ_TEST_HTML) {
    expect(preview.issues).toEqual([]);
    expect(preview.questions[0].answer).toBe("5");
    expect(preview.questions[6].answer).toBe("3");
    expect(preview.questions[6].options).toEqual(["1", "2", "3", "4", "5"].map((key) => ({ key, text: "" })));
  }
  for (const publish of [false, true]) {
    const response = await upload(post({ ...input, paperId: id, publish }), {});
    expect(response.status).toBe(200);
    expect(saved?.status).toBe(publish ? "published" : "draft");
  }
  saved = undefined;
  expect(await (await toggle(post({ enabled: true }), ctx)).json()).toMatchObject({ needsSource: true });
  const first = await toggle(post({ enabled: true, upload: input, resync: true }), ctx);
  expect(await first.json()).toMatchObject({ status: "published", questions: 50 });
  for (const enabled of [true, false, false, true, true]) {
    const response = await toggle(post({ enabled }), ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: enabled ? "published" : "draft" });
  }
});
