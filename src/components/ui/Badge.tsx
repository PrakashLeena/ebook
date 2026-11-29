/** Small pill: "Free" (green) or a price "Rs. 350" (gold). */
export function Badge({ kind, children }: { kind: "free" | "paid"; children: React.ReactNode }) {
  const style = kind === "free" ? "bg-free-tint text-free" : "bg-paid-tint text-paid";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${style}`}>{children}</span>;
}
