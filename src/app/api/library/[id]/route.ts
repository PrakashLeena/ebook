import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { ownedLibraryItem } from "@/lib/library/owned";
import { libraryItemFields } from "@/lib/library/presentation";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_INDEX = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET(_request: Request, ctx: RouteContext<"/api/library/[id]">) {
  try {
    const { user } = await requireLibraryUser();
    const id = objectId.safeParse((await ctx.params).id);
    if (!id.success) return Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
    const item = await ownedLibraryItem(user.id, id.data);
    if (!item) return Response.json({ error: "Not found" }, { status: 404, headers: NO_INDEX });
    return Response.json(
      { item: {
        ...libraryItemFields({
          id: id.data,
          medium: item.resource.medium,
          title: item.resource.title,
          customTitle: item.resource.customTitle,
          pageCount: item.resource.pageCount,
          lastReadPage: item.entitlement.lastReadPage,
        }),
        orderId: item.order.orderId,
        watermark: { name: user.name, email: user.email },
      } },
      { headers: NO_INDEX },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
