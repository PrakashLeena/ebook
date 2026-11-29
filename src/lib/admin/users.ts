import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { audit } from "@/lib/security/audit";

import { type Actor, AdminError } from "./resources";

export type UserRow = {
  _id: Types.ObjectId;
  email: string;
  name?: string;
  role?: string;
  banned?: boolean;
  createdAt?: Date;
};

/** Better Auth's "user" collection (role / banned are our additionalFields). */
export async function usersCollection() {
  const conn = await connectDb();
  return conn.connection.db!.collection<UserRow>("user");
}

/**
 * promote / demote / ban / unban. Admins can't demote or ban themselves (no lock-out), and a
 * ban also ends every session of that user immediately.
 */
export async function applyUserAction(targetId: string, action: "promote" | "demote" | "ban" | "unban", actor: Actor) {
  if (!Types.ObjectId.isValid(targetId)) throw new AdminError(404, "User not found");
  if (targetId === actor.id && (action === "demote" || action === "ban")) {
    throw new AdminError(400, "You can't demote or ban yourself");
  }
  const users = await usersCollection();
  const _id = new Types.ObjectId(targetId);
  const user = await users.findOne({ _id });
  if (!user) throw new AdminError(404, "User not found");

  const base = { actorId: actor.id, targetType: "user", targetId, ipHash: actor.ipHash, ua: actor.ua };
  if (action === "promote" || action === "demote") {
    const role = action === "promote" ? "ADMIN" : "USER";
    if ((user.role ?? "USER") === role) return { changed: false };
    await users.updateOne({ _id }, { $set: { role, updatedAt: new Date() } });
    await audit({ ...base, action: "user.role", before: { role: user.role ?? "USER" }, after: { role } });
    return { changed: true };
  }

  const banned = action === "ban";
  if (Boolean(user.banned) === banned) return { changed: false };
  await users.updateOne({ _id }, { $set: { banned, updatedAt: new Date() } });
  if (banned) {
    const conn = await connectDb();
    await conn.connection.db!.collection("session").deleteMany({ userId: _id });
  }
  await audit({ ...base, action: banned ? "user.ban" : "user.unban", before: { banned: Boolean(user.banned) }, after: { banned } });
  return { changed: true };
}
