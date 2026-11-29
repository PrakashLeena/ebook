"use client";

import { CircleCheck, Clock, Mail, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Status = { status: string; resourceId: string; downloadUrl: string | null };

export type ReturnStrings = {
  success: string;
  pending: string;
  pendingHint: string;
  failed: string;
  download: string;
  saveLinkOnce: string;
  checkEmail: string;
  lostLink: string;
  tryAgain: string;
};

const POLL_MS = 2000;
const POLL_MAX_MS = 60_000;

/**
 * Return page body (the page already verified this browser's checkout cookie). If not PAID yet,
 * poll GET /api/orders/[orderId]/status every 2 s for up to 60 s. The return URL never unlocks
 * anything — only the notify webhook does; the link it reveals is shown once (then: check email).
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
      const res = await fetch(`/api/orders/${orderId}/status?lang=${lang}`, { cache: "no-store", credentials: "same-origin" }).catch(() => null);
      if (res?.ok) {
        const next = (await res.json()) as Status;
        if (next.status !== "PENDING") {
          clearInterval(timer);
          setS(next);
        }
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [orderId, lang, s.status]);

  const lost = (
    <Link href={`/${lang}/resend-link`} className="text-sm underline">
      {strings.lostLink}
    </Link>
  );

  if (s.status === "PAID") {
    return (
      <div className="flex flex-col items-center gap-3 text-center" data-status="PAID">
        <CircleCheck aria-hidden size={40} className="text-free" />
        <p className="text-lg font-bold">{strings.success}</p>
        {s.downloadUrl ? (
          <>
            <a href={s.downloadUrl} rel="nofollow" className="flex min-h-12 w-full items-center justify-center rounded-[10px] bg-free px-4 font-bold text-white">
              {strings.download}
            </a>
            <p className="text-xs text-ink-2">{strings.saveLinkOnce}</p>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm">
            <Mail aria-hidden size={18} className="shrink-0" />
            {strings.checkEmail}
          </p>
        )}
        {lost}
      </div>
    );
  }

  if (s.status === "PENDING") {
    return (
      <div className="flex flex-col items-center gap-3 text-center" data-status="PENDING">
        <Clock aria-hidden size={40} className={timedOut ? "text-ink-2" : "animate-pulse text-paid"} />
        <p className="text-lg font-bold">{strings.pending}</p>
        <p className="text-sm text-ink-2">{strings.pendingHint}</p>
        {timedOut ? lost : null}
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
