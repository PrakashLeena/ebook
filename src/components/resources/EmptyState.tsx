import { FileSearch } from "lucide-react";

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-card px-4 py-8 text-center text-ink-2">
      <FileSearch aria-hidden size={28} />
      <p className="text-[15px]">{message}</p>
    </div>
  );
}
