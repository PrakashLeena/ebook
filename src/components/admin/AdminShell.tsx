import Link from "next/link";
import type { ReactNode } from "react";

import { SITE_NAME } from "@/shared/brand";

import { AdminToastProvider } from "./AdminToast";
import { LogoutButton } from "./LogoutButton";

/** docs/07-admin.md §1 screens (English-only admin). */
export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/resources", label: "Resources" },
  { href: "/admin/elaborations", label: "Elaborations" },
  { href: "/admin/bulk-upload", label: "Bulk upload" },
  { href: "/admin/subjects", label: "Subjects" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/sources", label: "Sources" },
  { href: "/admin/presets", label: "Presets" },
  { href: "/admin/dictionary", label: "Dictionary" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/audit", label: "Audit log" },
] as const;

/** Desktop-first, usable on mobile: top bar + sidebar (horizontal scroll strip on phones). */
export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-white">
        <Link href="/admin" className="font-bold">
          {SITE_NAME} Admin
        </Link>
        <div className="flex min-w-0 items-center gap-3 text-sm">
          <span className="truncate">{email}</span>
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label="Admin"
          className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line bg-paper p-2 md:w-48 md:shrink-0 md:flex-col md:overflow-visible md:border-r md:border-b-0 md:p-3"
        >
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-lg px-2.5 py-2 text-sm font-semibold whitespace-nowrap text-ink-2 hover:bg-card hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <main id="main" className="min-w-0 flex-1 p-4 md:p-6">
          <AdminToastProvider>{children}</AdminToastProvider>
        </main>
      </div>
    </div>
  );
}

/** Placeholder body for screens built in Phase 6. */
export function ComingInPhase6({ title }: { title: string }) {
  return (
    <div>
      <h1 className="mb-2 text-xl font-bold">{title}</h1>
      <p className="text-sm text-ink-2">This screen is built in Phase 6 (docs/07-admin.md).</p>
    </div>
  );
}
