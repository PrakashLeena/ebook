import { Types } from "mongoose";

import { type AppUser, getSession } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { McqAttempt } from "@/lib/db/models";
import { loadAnswerKey } from "@/lib/db/queries/practice";
import { serverEnv } from "@/lib/env";
import { gradeAttempt } from "@/lib/mcq/grade";
import { verifyAttempt } from "@/lib/mcq/token";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { practiceSlugSchema, practiceSubmitSchema } from "@/lib/validation/mcq.schema";
import type { McqResult } from "@/shared/mcq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

/**
 * POST { token, answers } → graded result with the answer key + explanations (docs/18 S5).
 * The token proves the server-side start time; signed-in students get the attempt saved once
 * (unique per attempt id). Anonymous practice is graded but not stored.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/practice/[slug]/submit">) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const slug = practiceSlugSchema.safeParse((await ctx.params).slug);
  if (!slug.success) return fail(404, "Not found");

  const limited = await rateLimit("practiceSubmit", hashIp(clientIp(request.headers)));
  if (!limited.ok) return tooManyRequests("en", limited.retryAfter);

  const raw = await request.text();
  if (raw.length > 32 * 1024) return fail(413, "Request too large");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid JSON");
  }
  const input = practiceSubmitSchema.safeParse(body);
  if (!input.success) return fail(400, "Invalid input");

  const key = await loadAnswerKey(slug.data);
  if (!key) return fail(404, "Not found");
  const secret = serverEnv().AUTH_SECRET;
  if (!secret) return fail(503, "Practice is not configured");
  const claims = verifyAttempt(input.data.token, key.id, secret);
  if (!claims) return fail(409, "expired");

  const submittedAt = Date.now();
  const graded = gradeAttempt(key.questions, input.data.answers, { startedAt: claims.t, submittedAt, durationSec: claims.d });

  let saved = false;
  const session = await getSession().catch(() => null);
  const user = session?.user as AppUser | undefined;
  if (user && !user.banned && (user.role === "STUDENT" || user.role === "ADMIN")) {
    try {
      await connectDb();
      await McqAttempt.updateOne(
        { userId: user.id, attemptId: claims.j },
        {
          $setOnInsert: {
            userId: user.id,
            setId: new Types.ObjectId(key.id),
            attemptId: claims.j,
            score: graded.score,
            total: graded.total,
            correct: graded.correct,
            wrong: graded.wrong,
            unanswered: graded.unanswered,
            answers: input.data.answers,
            startedAt: new Date(claims.t),
            submittedAt: new Date(submittedAt),
            timeUsedSec: graded.timeUsedSec,
            overtime: graded.overtime,
          },
        },
        { upsert: true },
      );
      saved = true;
    } catch (err) {
      console.error("practice: saving attempt failed", err instanceof Error ? err.message : err);
    }
  }
  const result: McqResult = { ...graded, saved };
  return Response.json(result, { headers: noStore });
}
