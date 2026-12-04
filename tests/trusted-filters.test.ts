import { describe, expect, it } from "vitest";

import { checkRepo, checkSource } from "../scripts/check-trusted";

const lines = (src: string) => checkSource("fixture.ts", src).map((f) => f.line);

describe("check:trusted (sanitizeFilter guard)", () => {
  it("finds no unwrapped query operators in src/ or scripts/", () => {
    expect(checkRepo()).toEqual([]);
  });

  it("flags operator objects on model queries, including inside $or", () => {
    expect(lines(`Order.updateMany({ userId: { $exists: false } }, { $set: { userId } });`)).toEqual([1]);
    expect(lines(`Resource.find({ _id: { $in: ids }, pageCount: { $gte: 1 } });`)).toEqual([1, 1]);
    expect(lines(`Order.find({ $or: [{ status: "PENDING", expiresAt: { $lt: now } }] });`)).toEqual([1]);
    // sanitizeFilter recurses into $or, so a trusted() around the whole $or protects nothing
    expect(lines(`trusted({ $or: [{ status: "PENDING", expiresAt: { $lt: now } }] });`)).toEqual([1]);
    expect(lines(`trusted({ $elemMatch: { sigValid: false, at: { $gte: d } } });`)).toEqual([]);
    expect(lines(`const range = { $gte: from, $lte: to };`)).toEqual([1]);
  });

  it("accepts trusted(), aggregation/update stages, raw driver calls and explained ignores", () => {
    expect(lines(`Order.find({ userId: trusted({ $exists: true }), at: trusted({ $gte: d }) });`)).toEqual([]);
    expect(lines(`Resource.aggregate([{ $match: { status: { $ne: "archived" } } }]);`)).toEqual([]);
    expect(lines(`Order.updateOne({ orderId }, { $pull: { notes: { at: { $lt: d } } } });`)).toEqual([]);
    expect(lines(`db.collection("session").find({ expiresAt: { $gt: now } });`)).toEqual([]);
    expect(lines(`Order.collection.countDocuments({ buyer: { $exists: false } });`)).toEqual([]);
    expect(lines(`// trusted-check-ignore: raw driver\ncol.find({ at: { $lt: now } });`)).toEqual([]);
    expect(lines(`// trusted-check-ignore:\ncol.find({ at: { $lt: now } });`)).toEqual([2]); // a reason is required
  });
});
