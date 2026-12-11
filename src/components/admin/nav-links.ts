/**
 * Admin navigation data. Kept out of AdminNav.tsx ("use client") on purpose: a server component
 * (the /admin/settings page) cannot call `.map` on an array exported from a client module — in a
 * production build it is a client reference and the page answers 500.
 */
import { BookOpenCheck, FileText, LayoutDashboard, Receipt, Users } from "lucide-react";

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
