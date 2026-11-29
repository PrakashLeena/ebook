import { AdminShell } from "@/components/admin/AdminShell";
import { requireAdminPage } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Every /admin page renders inside this layout: server-side role check first (the proxy only
 * looked for a cookie). Not logged in / stale (>12 h) → login; not ADMIN → 403 (forbidden.tsx).
 * Pages and actions still call requireAdmin*() themselves — never rely on the layout alone.
 */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  return <AdminShell email={admin.email}>{children}</AdminShell>;
}
