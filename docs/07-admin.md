# 07 — Admin Panel (`/admin`)

English UI only (the admin doesn't need to type Sinhala/Tamil — all titles come from the dictionary).
`robots: noindex`. Every page/server action → `requireAdmin()`. Visual reference: mockup screen 8.

## 1. Screens
| Route | Purpose |
|---|---|
| `/admin` | Dashboard: counts (resources by level/medium, drafts), downloads last 7/30 days (simple bar list), revenue this month, recent orders, failed notify signatures (alert) |
| `/admin/resources` | Table with filters (medium, level, stream, subject, category, year, status, paid). Bulk actions: publish, unpublish, archive, set price |
| `/admin/resources/new` | **Single upload** form (below) |
| `/admin/resources/[id]` | Edit metadata, replace file, toggle paid, view downloads |
| `/admin/bulk-upload` | Many PDFs at once with shared metadata + per-row year/part table |
| `/admin/subjects` | CRUD subjects: names (L3), level, **streams multi-select**, primary stream, grades, mediums, order |
| `/admin/categories` | CRUD tabs: names/singular (L3), levels, streams (empty = all), subjects (empty = all), default, supportsYearRange, defaultPaid/price, order |
| `/admin/sources` | Provinces / schools / FWC / universities; flag `showAsGradeChip` |
| `/admin/presets` | Package presets (Maths Trio…) |
| `/admin/dictionary` | View/edit every L3 term; shows "used by N resources"; save → regenerates affected titles |
| `/admin/orders` | Orders list + detail (items, status, PayHere data, notify log), refund/revoke, grant |
| `/admin/users` | Search users, see purchases, promote/demote (ADMIN only, confirm dialog, audited), ban |
| `/admin/audit` | Audit log viewer |

## 2. Single upload form (zero native-script typing)
Dropdowns are **dependent** and filtered (no free text):
1. Medium (ta/en/si) → 2. Level → 3. Stream (A/L only, informational; subjects filtered by it) → 4. Subject (only those with this level + medium) →
5. Category (only those allowed for level/stream/subject) → 6. Year (A/L, O/L; desc list current+1 … 1995) / Grade + Term (grades) →
7. Source (default: Department of Examinations for past papers) → 8. Paper part (Full / Part I / II / III / Marking Scheme / Answers) →
9. Syllabus (optional: old/new) → 10. Pricing: Free/Paid toggle (default from category), LKR price input appears when Paid, watermark checkbox, max downloads.
11. File dropzone → presigned PUT with progress (see `04-downloads.md`).
12. **Live label preview panel** shows generated EN / SI / TA titles + slug + "Appears in: Bio/Maths, Technology, Commerce → ICT" (from subject.streams).
13. Optional "Override title" checkbox → reveals three text inputs (for special books only).
14. Buttons: Save draft · Publish. Duplicate warning if sha256+medium exists.

Form = client component with `react-hook-form` + `zodResolver` using the **same schema** as the API.

## 3. Bulk upload
- Step 1: choose shared metadata (medium, level, subject, category, source, paid?).
- Step 2: drop up to 50 PDFs → table rows auto-filled by filename parser: `(\d{4})` → year; `ms|marking` → marking-scheme; `p1|part.?1|mcq` → part-1; `p2|part.?2|essay` → part-2; `t1|term.?1` → term 1.
- Step 3: admin fixes any row via dropdowns → upload all (3 parallel PUTs) → "Create N resources" (draft or publish).

## 4. Conventions
- Tables: server-paginated (`?page=&q=`), 50 rows.
- All mutations via Server Actions or `/api/admin/*` with Zod + `requireAdmin` + audit + `revalidateTag`.
- Destructive actions (delete, archive, demote) need a confirm dialog; delete = soft (status archived) — hard delete only removes R2 object after 30 days via cron.
