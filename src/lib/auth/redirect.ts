/**
 * Only same-site relative paths are allowed as post-login destinations (open-redirect guard):
 * must start with a single "/", no "//" or "/\", no scheme, no control characters, ≤ 512 chars.
 */
export function safeNextPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://local.invalid");
    if (url.origin !== "http://local.invalid") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

export const ADMIN_LOGIN_PATH = "/admin/login";

/** After an admin login we only ever go to /admin… (never a public page, never the login page itself). */
export function safeAdminNext(value: unknown): string {
  const next = safeNextPath(value, "/admin");
  const path = next.split(/[?#]/)[0];
  if (path !== "/admin" && !path.startsWith("/admin/")) return "/admin";
  if (path === ADMIN_LOGIN_PATH || path.startsWith(`${ADMIN_LOGIN_PATH}/`)) return "/admin";
  return next;
}

/** /admin/login?next=<encoded /admin path>[&reauth=1] */
export function adminLoginPath(next: string, reauth = false): string {
  return `${ADMIN_LOGIN_PATH}?next=${encodeURIComponent(safeAdminNext(next))}${reauth ? "&reauth=1" : ""}`;
}
