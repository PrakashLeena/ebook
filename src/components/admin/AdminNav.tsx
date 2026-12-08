"use client";

import { BookOpenCheck, FileText, LayoutDashboard, Receipt, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** docs/15 P2: the five everyday screens (bottom bar on phones, top of the sidebar on desktop). */
export const ADMIN_PRIMARY = [
  { href: "/admin", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/admin/resources", label: "Past Papers", Icon: FileText },
  { href: "/admin/elaborations", label: "Elaborations", Icon: BookOpenCheck },
  { href: "/admin/orders", label: "Orders", Icon: Receipt },
  { href: "/admin/users", label: "Students", Icon: Users },
] as const;

/** Everything else lives under Settings (/admin/settings on phones, a sidebar group on desktop). */
export const ADMIN_SETTINGS = [
  { href: "/admin/bulk-upload", label: "Bulk upload", hint: "Many PDFs at once" },
  { href: "/admin/mcq", label: "MCQ Practice", hint: "Timed quizzes from past papers" },
  { href: "/admin/subjects", label: "Subjects", hint: "Names, streams, mediums" },
  { href: "/admin/categories", label: "Categories", hint: "Past papers, books, defaults" },
  { href: "/admin/sources", label: "Sources", hint: "DoE, schools, provinces" },
  { href: "/admin/presets", label: "Presets", hint: "Subject bundles" },
  { href: "/admin/dictionary", label: "Dictionary", hint: "Trilingual labels" },
  { href: "/admin/audit", label: "Audit log", hint: "Who changed what" },
] as const;

const isActive = (path: string, href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
const inSettings = (path: string) => path === "/admin/settings" || ADMIN_SETTINGS.some((s) => isActive(path, s.href));

/** Desktop (≥ 768px) left sidebar: primary screens, then the Settings group. */
export function AdminSidebar() {
  const path = usePathname() ?? "/admin";
  const item = (href: string, label: string, Icon?: typeof Settings) => {
    const on = isActive(path, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={on ? "page" : undefined}
        className={`flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition-colors duration-100 ${
          on ? "bg-card text-ink shadow-sm" : "text-ink-2 hover:bg-card hover:text-ink"
        }`}
      >
        {Icon ? <Icon aria-hidden size={16} /> : <span aria-hidden className="w-4" />}
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Admin" className="hidden w-52 shrink-0 flex-col gap-0.5 border-r border-line bg-paper p-3 md:flex">
      {ADMIN_PRIMARY.map((i) => item(i.href, i.label, i.Icon))}
      <p className="mt-4 mb-1 flex items-center gap-2 px-2.5 text-[11px] font-bold tracking-wide text-ink-2 uppercase">
        <Settings aria-hidden size={14} />
        Settings
      </p>
      {ADMIN_SETTINGS.map((i) => item(i.href, i.label))}
    </nav>
  );
}

/** Phones (< 768px): fixed bottom bar with the five primary screens. */
export function AdminBottomBar() {
  const path = usePathname() ?? "/admin";
  return (
    <nav
      aria-label="Admin"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgb(0_0_0/0.05)] md:hidden"
    >
      {ADMIN_PRIMARY.map(({ href, label, Icon }) => {
        const on = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-bold active:scale-[.97] ${on ? "text-ink" : "text-ink-2"}`}
          >
            <Icon aria-hidden size={20} strokeWidth={on ? 2.4 : 1.8} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Settings shortcut in the top bar on phones (highlighted while inside a settings screen). */
export function AdminSettingsLink() {
  const path = usePathname() ?? "/admin";
  const on = inSettings(path);
  return (
    <Link
      href="/admin/settings"
      aria-label="Settings"
      aria-current={on ? "page" : undefined}
      className={`flex size-9 items-center justify-center rounded-lg border md:hidden ${on ? "border-white bg-white/15" : "border-white/30"}`}
    >
      <Settings aria-hidden size={17} />
    </Link>
  );
}
