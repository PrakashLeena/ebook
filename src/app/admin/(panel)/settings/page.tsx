import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { ADMIN_SETTINGS } from "@/components/admin/nav-links";
import { PageTitle } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/settings — everything that is not one of the five everyday screens (docs/15 P2). */
export default async function AdminSettings() {
  await requireAdminPage();
  return (
    <div>
      <PageTitle title="Settings" />
      <ul className="grid gap-2 sm:grid-cols-2">
        {ADMIN_SETTINGS.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 py-3 hover:border-ink/30 active:scale-[.99]">
              <span className="min-w-0 flex-1">
                <b className="block">{s.label}</b>
                <span className="text-xs text-ink-2">{s.hint}</span>
              </span>
              <ChevronRight aria-hidden size={18} className="text-ink-2" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
