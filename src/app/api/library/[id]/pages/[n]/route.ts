import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { z } from "zod";

import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { audit } from "@/lib/security/audit";
import { ownedLibraryItem } from "@/lib/library/owned";
import { clientIp, hashIp } from "@/lib/security/ip";
import { getObjectStream, headObject } from "@/lib/r2/objects";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pageNumber = z.coerce.number().int().min(1).max(100_000);
const widthValue = z.enum(["800", "1400"]).transform(Number);
const headers = {
  "Cache-Control": "private, no-store",
  "Content-Disposition": "inline",
  "Content-Type": "image/webp",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/library/[id]/pages/[n]">,
) {
  try {
    const { user } = await requireLibraryUser();
    const params = await ctx.params;
    const id = objectId.safeParse(params.id);
    const page = pageNumber.safeParse(params.n);
    const query = new URL(request.url).searchParams;
    const width = widthValue.safeParse(query.get("w"));
    if (!id.success || !page.success || !width.success) return Response.json({ error: "Not found" }, { status: 404, headers });

    const item = await ownedLibraryItem(user.id, id.data);
    if (!item || page.data > (item.resource.pageCount ?? 0)) return Response.json({ error: "Not found" }, { status: 404, headers });

    const ipHash = hashIp(clientIp(request.headers));
    const userHash = createHash("sha256").update(user.id).digest("hex");
    const limited = await Promise.all([
      rateLimit("libraryPageUser5m", userHash),
      rateLimit("libraryPageIp5m", ipHash),
      rateLimit("libraryPageUserDay", userHash),
      rateLimit("libraryPageIpDay", ipHash),
    ]);
    const blocked = limited.find((result) => !result.ok);
    if (blocked && !blocked.ok) {
      await audit({
        action: "library.rate-limit",
        targetType: "user",
        targetId: user.id,
        ipHash,
        after: { page: page.data, width: width.data },
      });
      return Response.json(
        { error: "Too many pages requested" },
        { status: 429, headers: { ...headers, "Retry-After": String(blocked.retryAfter) } },
      );
    }

    const key = `${item.resource.pagesPrefix}${page.data}-${width.data}.webp`;
    const head = await headObject("private", key);
    if (!head || head.contentType !== "image/webp") return Response.json({ error: "Not found" }, { status: 404, headers });
    const nodeStream = await getObjectStream("private", key);
    const stream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new Response(stream, {
      status: 200,
      headers: { ...headers, "Content-Length": String(head.size) },
    });
  } catch (error) {
    if (error instanceof Error && "name" in error && error.name === "NoSuchKey") {
      return Response.json({ error: "Not found" }, { status: 404, headers });
    }
    return authErrorResponse(error);
  }
}
