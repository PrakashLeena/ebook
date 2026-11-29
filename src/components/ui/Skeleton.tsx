/**
 * Shimmer placeholders shown by route `loading.tsx` files while a content page streams in
 * (docs/09 §A1). Pure markup + CSS (`.skeleton` in globals.css); static under reduced motion.
 * Route params are not available to loading UI, so it carries no text at all.
 */
function Block({ className }: { className: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

export function PageSkeleton({ rows = 6, tabs = false, builder = false }: { rows?: number; tabs?: boolean; builder?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
        <Block className="size-11 rounded-[10px]" />
        <Block className="h-5 w-20 flex-1 sm:flex-none" />
        <Block className="ml-auto h-11 w-32 rounded-[10px]" />
      </div>
      <div className="mx-auto w-full max-w-3xl px-3 pt-4">
        <Block className="mb-3 h-3 w-48" />
        <Block className="mb-4 h-7 w-56" />
        {tabs ? (
          <div className="mb-3 flex gap-2 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <Block key={i} className="h-11 w-28 shrink-0 rounded-full" />
            ))}
          </div>
        ) : null}
        <div className="flex flex-col gap-2">
          {Array.from({ length: rows }, (_, i) => (
            <Block key={i} className="h-[60px] w-full" />
          ))}
        </div>
        {builder ? <Block className="mt-4 h-72 w-full rounded-2xl" /> : null}
      </div>
    </div>
  );
}
