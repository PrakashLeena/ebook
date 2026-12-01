import type { Lang } from "@/shared/i18n/locales";

/** 1_234_567 → "1.2 MB"; under 1 MB shows KB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

const CURRENCY_PREFIX: Record<Lang, string> = { en: "Rs.", si: "රු.", ta: "ரூ." };

/** 35_000 cents → "Rs. 350" (decimals only when needed). Display only — PayHere uses "350.00". */
export function formatPrice(cents: number, lang: Lang): string {
  const rupees = cents / 100;
  const amount = Number.isInteger(rupees)
    ? rupees.toLocaleString("en-LK")
    : rupees.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${CURRENCY_PREFIX[lang]} ${amount}`;
}
