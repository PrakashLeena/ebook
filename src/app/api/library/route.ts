import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { ownedLibrary } from "@/lib/library/owned";
import { libraryItemFields } from "@/lib/library/presentation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await requireLibraryUser();
    await connectDb();
    const { resources, paidEntitlements, orderById } = await ownedLibrary(user.id);
    const byResource = new Map<string, (typeof paidEntitlements)[number]>();
    for (const entitlement of paidEntitlements) {
      const key = String(entitlement.resourceId);
      if (!byResource.has(key)) byResource.set(key, entitlement);
    }
    return Response.json(
      {
        items: resources.map((resource) => {
          const id = String(resource._id);
          const entitlement = byResource.get(id);
          const order = entitlement ? orderById.get(entitlement.orderId) : undefined;
          return {
            ...libraryItemFields({
              id,
              medium: resource.medium,
              title: resource.title,
              customTitle: resource.customTitle,
              pageCount: resource.pageCount,
              lastReadPage: entitlement?.lastReadPage,
            }),
            orderId: entitlement?.orderId,
            paidAt: order?.paidAt?.toISOString() ?? null,
            watermark: { name: user.name, email: user.email },
          };
        }),
      },
      { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
