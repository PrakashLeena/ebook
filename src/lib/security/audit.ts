import "server-only";

import { Types } from "mongoose";

import { connectDb } from "@/lib/db/connect";
import { AuditLog, type AuditAction } from "@/lib/db/models";

export type AuditEntry = {
  actorId?: string | null; // unset for system actions (webhook, scripts)
  action: AuditAction;
  targetType: string;
  targetId: string;
  before?: unknown;
  after?: unknown;
  ipHash?: string;
  ua?: string | null;
};

/**
 * Append to the audit log (docs/06-security.md §10). Never throws: a failed audit write is logged
 * but must not break the user action — callers that *require* an audit trail should await and
 * check the returned boolean.
 */
export async function audit(entry: AuditEntry): Promise<boolean> {
  try {
    await connectDb();
    await AuditLog.create({
      actorId: entry.actorId && Types.ObjectId.isValid(entry.actorId) ? new Types.ObjectId(entry.actorId) : undefined,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      before: entry.before,
      after: entry.after,
      ip: entry.ipHash,
      ua: entry.ua?.slice(0, 300) ?? undefined,
    });
    return true;
  } catch (err) {
    console.error("audit write failed", { action: entry.action, error: err instanceof Error ? err.message : err });
    return false;
  }
}
