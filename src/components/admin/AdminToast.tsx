"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

type ToastItem = { id: number; message: string; tone: "ok" | "error"; undo?: () => void };
type ToastApi = (message: string, opts?: { tone?: "ok" | "error"; undo?: () => void }) => void;

const ToastContext = createContext<ToastApi>(() => undefined);

/** Small admin toast (English-only): bottom-centre, 5 s, optional Undo. */
export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const push = useCallback<ToastApi>((message, opts) => {
    const id = next.current++;
    setItems((list) => [...list.slice(-2), { id, message, tone: opts?.tone ?? "ok", undo: opts?.undo }]);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(7.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDone={() => setItems((list) => list.filter((x) => x.id !== t.id))} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onDone }: { item: ToastItem; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 5000);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white shadow-lg ${item.tone === "error" ? "bg-margin" : "bg-ink"}`}
    >
      <span className="min-w-0 flex-1">{item.message}</span>
      {item.undo ? (
        <button
          type="button"
          className="shrink-0 rounded-md px-2 py-1 underline hover:bg-white/10"
          onClick={() => {
            item.undo!();
            onDone();
          }}
        >
          Undo
        </button>
      ) : null}
    </div>
  );
}

export const useAdminToast = () => useContext(ToastContext);
