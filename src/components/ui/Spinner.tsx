import { LoaderCircle } from "lucide-react";

/** Small inline spinner (static under prefers-reduced-motion — see globals.css). */
export function Spinner({ size = 18, className = "" }: { size?: number; className?: string }) {
  return <LoaderCircle aria-hidden size={size} className={`shrink-0 animate-spin ${className}`} />;
}
