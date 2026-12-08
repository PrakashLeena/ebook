/**
 * Practice countdown (docs/18 S5). Client-safe and pure, so it is unit-tested with a fake clock.
 * The end time comes from the server-signed start (`t` + `d` in the attempt token) corrected by
 * the client↔server clock offset measured when the attempt started.
 */

/** Read the (unverified) start + duration from an attempt token — only to draw the countdown. */
export function peekAttempt(token: string): { t: number; d: number } | null {
  try {
    const body = token.split(".")[0] ?? "";
    const json = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/"))) as { t?: unknown; d?: unknown };
    return typeof json.t === "number" && typeof json.d === "number" ? { t: json.t, d: json.d } : null;
  } catch {
    return null;
  }
}

/** Milliseconds left (never negative). `offsetMs` = server time − client time. */
export const remainingMs = (startedAt: number, durationSec: number, clientNow: number, offsetMs = 0) =>
  Math.max(0, startedAt + durationSec * 1000 - (clientNow + offsetMs));

export type ClockTone = "normal" | "warn" | "danger";
/** Amber from 10 minutes left, red from 2 minutes. */
export const clockTone = (ms: number): ClockTone => (ms <= 120_000 ? "danger" : ms <= 600_000 ? "warn" : "normal");

/** "1:59:07" / "09:05". */
export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Tick every second; call onExpire exactly once when time runs out (also right away if it already
 * has — e.g. the tab slept past the end). Returns a stop function.
 */
export function startCountdown(opts: {
  startedAt: number;
  durationSec: number;
  offsetMs?: number;
  now?: () => number;
  onTick: (ms: number) => void;
  onExpire: () => void;
}): () => void {
  const now = opts.now ?? Date.now;
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = () => {
    const ms = remainingMs(opts.startedAt, opts.durationSec, now(), opts.offsetMs);
    opts.onTick(ms);
    if (ms <= 0) {
      if (!done) {
        done = true;
        opts.onExpire();
      }
      return;
    }
    // Wake on the next whole second (keeps the display in step after throttled timers).
    timer = setTimeout(step, Math.min(1000, ms % 1000 || 1000));
  };
  step();
  return () => {
    done = true;
    if (timer) clearTimeout(timer);
  };
}
