"use client";

import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Status = { status: string; resourceId: string; downloadsLeft?: number };

export type ReturnStrings = {
  success: string;
  pending: string;
  pendingHint: string;
  failed: string;
  download: string;
  downloadsLeft: string; // "{n} downloads left"
  myPurchases: string;
  tryAgain: string;
};

const POLL_MS = 2000;
const POLL_MAX_MS = 60_000;

/**
 * Return page body: if not PAID yet, poll GET /api/orders/[orderId]/status every 2 s for up
 * to 60 s. The return URL itself never unlocks anything — only the notify webhook does.
 */
export function ReturnStatus({ orderId, lang, initial, strings }: { orderId: string; lang: string; initial: Status; strings: ReturnStrings }) {
  const [s, setS] = useState<Status>(initial);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (s.status !== "PENDING") return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > POLL_MAX_MS) {
        clearInterval(timer);
        setTimedOut(true);
        return;
      }
      const res = await fetch(`/api/orders/${orderId}/status`, { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const next = (await res.json()) as Status;
        if (next.status !== "PENDING") {
          clearInterval(timer);
          setS(next);
        }
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [orderId, s.status]);

  if (s.status === "PAID") {
    return (
      <div className="flex flex-col items-center gap-3 text-center" data-status="PAID">
        <CircleCheck aria-hidden size={40} className="text-free" />
        <p className="text-lg font-bold">{strings.success}</p>
        <a href={`/api/download/${s.resourceId}?lang=${lang}`} className="flex min-h-12 w-full items-center justify-center rounded-[10px] bg-free px-4 font-bold text-white">
          {strings.download}
        </a>
        {s.downloadsLeft != null ? <p className="text-xs text-ink-2">{strings.downloadsLeft.replace("{n}", String(s.downloadsLeft))}</p> : null}
        <Link href={`/${lang}/account`} className="text-sm underline">
          {strings.myPurchases}
        </Link>
      </div>
    );
  }

  if (s.status === "PENDING") {
    return (
      <div className="flex flex-col items-center gap-3 text-center" data-status="PENDING">
        <Clock aria-hidden size={40} className={timedOut ? "text-ink-2" : "animate-pulse text-paid"} />
        <p className="text-lg font-bold">{strings.pending}</p>
        <p className="text-sm text-ink-2">{strings.pendingHint}</p>
        <Link href={`/${lang}/account`} className="text-sm underline">
          {strings.myPurchases}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center" data-status={s.status}>
      <TriangleAlert aria-hidden size={40} className="text-margin" />
      <p className="text-lg font-bold">{strings.failed}</p>
      <Link href={`/${lang}/checkout/${s.resourceId}`} className="text-sm underline">
        {strings.tryAgain}
      </Link>
    </div>
  );
}
