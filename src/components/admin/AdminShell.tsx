import Link from "next/link";
import type { ReactNode } from "react";

import { SITE_NAME } from "@/shared/brand";

import { AdminBottomBar, AdminSettingsLink, AdminSidebar } from "./AdminNav";
import { AdminToastProvider } from "./AdminToast";
import { LogoutButton } from "./LogoutButton";

/**
 * docs/15 P2: desktop = top bar + left sidebar; phones = top bar (with Settings) + a fixed bottom
 * bar of the five everyday screens. Content gets bottom padding so the bar never covers it.
 */
export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="flex items-center justify-between gap-3 bg-ink px-4 py-2.5 text-white">
        <Link href="/admin" className="shrink-0 font-bold">
          {SITE_NAME} Admin
        </Link>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden truncate sm:inline">{email}</span>
          <AdminSettingsLink />
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-1">
        <AdminSidebar />
        <main id="main" className="min-w-0 flex-1 p-4 pb-24 md:p-6">
          <AdminToastProvider>{children}</AdminToastProvider>
        </main>
      </div>
      <AdminBottomBar />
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
