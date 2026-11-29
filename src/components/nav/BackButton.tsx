import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** Goes to the parent route (not history.back()) so it works from shared links. */
export function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-[10px] border border-line bg-card text-ink transition-transform duration-150 active:scale-[0.96]"
    >
      <ArrowLeft aria-hidden size={20} />
    </Link>
  );
}
