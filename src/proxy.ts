import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { adminLoginPath } from "@/lib/auth/redirect";
import { decide } from "@/lib/security/proxy-rules";
import { isGoneSlug } from "@/lib/seo/gone";
import { SITE_NAME } from "@/shared/brand";

/**
 * Cheap, cookie-only gate for /admin and /api/admin (docs/06-security.md §2) and a subject's Elaborations
 * section (a real 307 for signed-out visitors; the page re-checks the session) + branded 404
 * for unknown first segments + 410 Gone for archived resource pages (docs/09 §B2). Public pages (incl. checkout/download) never need a login.
 * Defence in depth only: every admin page/route still calls requireAdmin() on the server.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (/^\/(?:ta|en|si)\/(?:download|resend-link)(?:\/|$)/.test(pathname) || pathname === "/api/resend-link") {
    return new NextResponse(LEGACY_LIBRARY_HTML, {
      status: 410,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      },
    });
  }
  if (
    pathname.startsWith("/images/bg/") &&
    request.headers.get("save-data")?.toLowerCase() === "on"
  ) {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store", Vary: "Save-Data" } });
  }

  const decision = decide(pathname, search);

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

    case "student-page": {
      // Cookie presence only (like /admin); the page still checks the real session (requireStudentPage).
      if (!getSessionCookie(request)) {
        const res = NextResponse.redirect(new URL(`/${decision.lang}/login?next=${encodeURIComponent(decision.next)}`, request.url), 307);
        res.headers.set("Cache-Control", "no-store");
        res.headers.set("X-Robots-Tag", "noindex, nofollow");
        return withRememberedLang(request, res);
      }
      return withRememberedLang(request, NextResponse.next());
    }

    case "resource-page": {
      if (!(await isGoneSlug(decision.slug))) return withRememberedLang(request, NextResponse.next());
      return withRememberedLang(request, new NextResponse(GONE_HTML, {
        status: 410,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex",
          "Cache-Control": "public, max-age=300",
        },
      }));
    }

    default:
      return withRememberedLang(request, NextResponse.next());
  }
}

/**
 * The remembered medium (`ebook_lang`) is written by <RememberLang/> in the browser, not here: the proxy
 * cannot tell a router prefetch of /en/… from a visit, and a Set-Cookie also makes static pages uncacheable.
 */
function withRememberedLang(_request: NextRequest, response: NextResponse): NextResponse {
  return response;
}

/** Minimal trilingual 410 page for archived papers (no app shell: it is answered here). */
const GONE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Removed · ${SITE_NAME}</title><style>body{font-family:system-ui,sans-serif;background:#faf7f0;color:#1b2a4a;margin:0;display:grid;place-items:center;min-height:100dvh;padding:16px;text-align:center}a{color:#1b2a4a;font-weight:700}</style></head><body><main><h1>This paper was removed</h1><p lang="ta">இந்த வினாத்தாள் நீக்கப்பட்டது</p><p lang="si">මෙම ප්‍රශ්න පත්‍රය ඉවත් කර ඇත</p><p><a href="/">${SITE_NAME}</a></p></main></body></html>`;

const LEGACY_LIBRARY_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Paid downloads retired · ${SITE_NAME}</title></head><body><main><h1>Paid downloads are no longer available</h1><p>Sign in and open your Library to read purchased books.</p><p><a href="/en/login">Student sign in</a></p></main></body></html>`;

export const config = {
  // Everything except Next's static asset pipeline; finer decisions happen in decide().
  matcher: ["/((?!_next/static|_next/image).*)"],
};
