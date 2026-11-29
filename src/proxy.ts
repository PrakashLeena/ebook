import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { decide, loginRedirectPath } from "@/lib/security/proxy-rules";

/**
 * Cheap, cookie-only gate (docs/06-security.md §2) + branded 404 for unknown first segments.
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

    case "admin-page": {
      if (!getSessionCookie(request)) {
        return NextResponse.redirect(new URL(loginRedirectPath("en", pathname + search), request.url));
      }
      const res = NextResponse.next();
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }

    case "user-page":
      if (!getSessionCookie(request)) {
        return NextResponse.redirect(new URL(loginRedirectPath(decision.lang, pathname + search), request.url));
      }
      return NextResponse.next();

    default:
      return NextResponse.next();
  }
}

export const config = {
  // Everything except Next's static asset pipeline; finer decisions happen in decide().
  matcher: ["/((?!_next/static|_next/image).*)"],
};
