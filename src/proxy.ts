import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { adminLoginPath } from "@/lib/auth/redirect";
import { decide } from "@/lib/security/proxy-rules";

/**
 * Cheap, cookie-only gate for /admin and /api/admin ONLY (docs/06-security.md §2) + branded 404
 * for unknown first segments. Public pages (incl. checkout/download) never need a login.
 * Defence in depth only: every admin page/route still calls requireAdmin() on the server.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const decision = decide(pathname);

  switch (decision.kind) {
    case "not-found":
      // A path no route matches → the branded global-not-found page with a 404 status.
      return NextResponse.rewrite(new URL("/en/__not-found", request.url));

    case "admin-api":
      if (!getSessionCookie(request)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
      return NextResponse.next();

    case "admin-login": {
      const res = NextResponse.next();
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }

    case "admin-page": {
      if (!getSessionCookie(request)) {
        return NextResponse.redirect(new URL(adminLoginPath(pathname + search), request.url));
      }
      const res = NextResponse.next();
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }

    default:
      return NextResponse.next();
  }
}

export const config = {
  // Everything except Next's static asset pipeline; finer decisions happen in decide().
  matcher: ["/((?!_next/static|_next/image).*)"],
};
