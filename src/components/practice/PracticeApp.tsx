"use client";

import { Check, ChevronLeft, ChevronRight, Clock, Flag, LayoutGrid, RotateCcw, Send, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Spinner } from "@/components/ui/Spinner";
import { clockTone, formatClock, peekAttempt, remainingMs, startCountdown } from "@/lib/mcq/clock";
import { isBlankChoice, type McqAnswers, type McqLayout, type McqQuestionPublic, type McqResult } from "@/shared/mcq";

import type { PracticeStrings } from "./strings";


type Stored = { token: string; offset: number; answers: McqAnswers; flags: number[]; current: number };
type Phase = "intro" | "running" | "submitting" | "results";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
const noopSubscribe = () => () => {};
const storageKey = (slug: string) => `slb_mcq_${slug}`;
function readStored(slug: string): Stored | null {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    const s = raw ? (JSON.parse(raw) as Stored) : null;
    return s && typeof s.token === "string" && peekAttempt(s.token) ? s : null;
  } catch {
    return null;
  }
}
function writeStored(slug: string, s: Stored | null) {
  try {
    if (s) localStorage.setItem(storageKey(slug), JSON.stringify(s));
    else localStorage.removeItem(storageKey(slug));
  } catch {
    /* private mode: the attempt still works, it just won't survive a refresh */
  }
}

const numbersOnly = (q: McqQuestionPublic) => q.options.every((o) => isBlankChoice(o.html));
const OPTION_GRID: Record<McqLayout, string> = {
  list: "grid-cols-1",
  grid: "grid-cols-1 sm:grid-cols-2",
  row: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
  figure: "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5",
};

/**
 * MCQ Practice (docs/18 S5). Start → POST /start gives a signed token (server start time) →
 * one question per screen, palette, flags, answers saved to localStorage → Submit (or auto-submit
 * at 0:00) → POST /submit grades on the server → results + review. Answers are never in the page.
 */
export function PracticeApp({
  slug,
  title,
  questions,
  durationSec,
  paperHref,
  loginHref,
  strings,
}: {
  slug: string;
  title: string;
  questions: McqQuestionPublic[];
  durationSec: number;
  paperHref: string;
  loginHref: string;
  strings: PracticeStrings;
}) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [attempt, setAttempt] = useState<Stored | null>(null);
  const [msLeft, setMsLeft] = useState(durationSec * 1000);
  const [result, setResult] = useState<McqResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [wrongOnly, setWrongOnly] = useState(false);
  const paletteId = useId();
  const confirmId = useId();
  const submitting = useRef(false);
  const questionRef = useRef<HTMLElement>(null);
  const touch = useRef({ x: 0, y: 0 });

  const total = questions.length;
  const byN = useMemo(() => new Map(questions.map((q) => [q.n, q])), [questions]);

  // An unfinished attempt in this browser (read on render; localStorage is the source of truth).
  const hasStored = useSyncExternalStore(
    noopSubscribe,
    () => readStored(slug) != null,
    () => false,
  );
  const resumable = hasStored && phase === "intro";

  const update = useCallback(
    (fn: (s: Stored) => Stored) =>
      setAttempt((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        writeStored(slug, next);
        return next;
      }),
    [slug],
  );

  const submit = useCallback(
    async (s: Stored | null) => {
      if (!s || submitting.current) return;
      submitting.current = true;
      setPhase("submitting");
      setMessage(null);
      try {
        const res = await fetch(`/api/practice/${slug}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: s.token, answers: s.answers }),
        });
        if (res.status === 409) {
          writeStored(slug, null);
          setAttempt(null);
          setPhase("intro");
          setMessage(strings.practiceExpired);
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const r = (await res.json()) as McqResult;
        writeStored(slug, null);
        setAttempt(null); // stops the countdown
        setResult(r);
        setPhase("results");
        window.scrollTo({ top: 0 });
      } catch {
        setPhase("running");
        setMessage(strings.practiceError);
      } finally {
        submitting.current = false;
      }
    },
    [slug, strings.practiceError, strings.practiceExpired],
  );

  // The countdown runs from the signed start time; at 0:00 it submits on its own.
  const attemptRef = useRef(attempt);
  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);
  const token = attempt?.token;
  const offset = attempt?.offset ?? 0;
  useEffect(() => {
    if (!token) return; // only while an attempt is running (results / intro clear it)
    const claims = peekAttempt(token);
    if (!claims) return;
    return startCountdown({
      startedAt: claims.t,
      durationSec: claims.d,
      offsetMs: offset,
      onTick: setMsLeft,
      onExpire: () => void submit(attemptRef.current),
    });
  }, [token, offset, submit]);

  // Starting or changing question: bring the question's top out from under the sticky header + bar.
  const currentQ = attempt?.current ?? -1;
  useEffect(() => {
    const el = questionRef.current;
    if (el && el.getBoundingClientRect().top < 120) el.scrollIntoView({ block: "start" });
  }, [currentQ, token]);

  async function start(resume: boolean) {
    setMessage(null);
    if (resume) {
      const s = readStored(slug);
      if (s) {
        setAttempt(s);
        setPhase("running");
        const c = peekAttempt(s.token);
        if (c) setMsLeft(remainingMs(c.t, c.d, Date.now(), s.offset));
        return;
      }
    }
    setStarting(true);
    try {
      const res = await fetch(`/api/practice/${slug}/start`, { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { token: string; serverNow: number };
      const s: Stored = { token: data.token, offset: data.serverNow - Date.now(), answers: {}, flags: [], current: 0 };
      writeStored(slug, s);
      setAttempt(s);
      setMsLeft(durationSec * 1000);
      setPhase("running");
    } catch {
      setMessage(strings.practiceError);
    } finally {
      setStarting(false);
    }
  }

  function retry() {
    writeStored(slug, null);
    setAttempt(null);
    setResult(null);
    setWrongOnly(false);
    setPhase("intro");
    window.scrollTo({ top: 0 });
  }

  // ── Intro ──────────────────────────────────────────────────────────────────────────────────
  if (phase === "intro") {
    return (
      <section className="card mx-auto flex max-w-2xl flex-col gap-4 rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap gap-2 text-sm font-bold">
          <span className="rounded-full bg-ink/8 px-3 py-1">{fill(strings.practiceQuestions, { n: total })}</span>
          <span className="flex items-center gap-1 rounded-full bg-ink/8 px-3 py-1">
            <Clock aria-hidden size={14} />
            {fill(strings.practiceDuration, { t: formatClock(durationSec * 1000) })}
          </span>
        </div>
        <div>
          <h2 className="mb-2 text-base font-extrabold">{strings.practiceRulesTitle}</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-ink-2">
            <li>{strings.practiceRule1}</li>
            <li>{strings.practiceRule2}</li>
            <li>{strings.practiceRule3}</li>
            <li>{strings.practiceRuleFree}</li>
          </ul>
        </div>
        {message ? (
          <p role="alert" className="rounded-lg bg-margin/10 p-3 text-sm text-margin">
            {message}
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          {resumable ? (
            <button type="button" onClick={() => start(true)} className="btn-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-base font-bold">
              {strings.practiceResume}
            </button>
          ) : null}
          <button
            type="button"
            data-practice-start
            disabled={starting}
            onClick={() => start(false)}
            className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-base font-bold ${resumable ? "border border-line bg-card text-ink" : "btn-primary"}`}
          >
            {starting ? <Spinner size={18} /> : null}
            {strings.practiceStart}
          </button>
        </div>
        <Link href={paperHref} prefetch={false} className="text-center text-sm font-semibold text-ink-2 underline">
          {strings.practicePaperLink}
        </Link>
      </section>
    );
  }

  // ── Results ────────────────────────────────────────────────────────────────────────────────
  if (phase === "results" && result) {
    const list = result.review.filter((r) => !wrongOnly || !r.correct);
    return (
      <section className="mx-auto flex max-w-3xl flex-col gap-4" aria-live="polite">
        <div className="card flex flex-col gap-3 rounded-2xl p-5 text-center">
          <p className="text-sm font-bold text-ink-2">{strings.practiceScore}</p>
          <p data-practice-score className="text-5xl font-extrabold tabular-nums">
            {result.score}
            <span className="text-2xl text-ink-2">/{result.total}</span>
          </p>
          <p className="text-lg font-bold tabular-nums">{result.percent}%</p>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <span className="rounded-xl bg-free-tint p-2 font-bold text-free min-w-0">
              {result.correct}
              <br />
              <span className="text-xs font-semibold [overflow-wrap:anywhere] [hyphens:auto]">{strings.practiceCorrect}</span>
            </span>
            <span className="rounded-xl bg-margin/10 p-2 font-bold text-margin min-w-0">
              {result.wrong}
              <br />
              <span className="text-xs font-semibold [overflow-wrap:anywhere] [hyphens:auto]">{strings.practiceWrong}</span>
            </span>
            <span className="rounded-xl bg-ink/8 p-2 font-bold min-w-0">
              {result.unanswered}
              <br />
              <span className="text-xs font-semibold [overflow-wrap:anywhere] [hyphens:auto]">{strings.practiceUnanswered}</span>
            </span>
          </div>
          <p className="text-sm text-ink-2">{fill(strings.practiceTimeUsed, { t: formatClock(result.timeUsedSec * 1000) })}</p>
          {result.overtime ? <p className="text-sm font-semibold text-paid">{strings.practiceOvertime}</p> : null}
          {result.saved ? (
            <p className="flex items-center justify-center gap-1 text-sm font-semibold text-free">
              <Check aria-hidden size={15} /> {strings.practiceSaved}
            </p>
          ) : (
            <Link href={loginHref} rel="nofollow" className="text-sm font-semibold underline">
              {strings.practiceSignInToSave}
            </Link>
          )}
          <button type="button" onClick={retry} className="btn-primary mx-auto flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold">
            <RotateCcw aria-hidden size={16} /> {strings.practiceRetry}
          </button>
        </div>

        <div role="group" className="flex gap-1 self-start rounded-full border border-line bg-card p-0.5 text-sm font-semibold">
          {[false, true].map((w) => (
            <button
              key={String(w)}
              type="button"
              aria-pressed={wrongOnly === w}
              onClick={() => setWrongOnly(w)}
              className={`min-h-10 rounded-full px-4 ${wrongOnly === w ? "bg-ink text-white" : "text-ink-2"}`}
            >
              {w ? `${strings.practiceWrongOnly} (${result.wrong + result.unanswered})` : strings.practiceShowAll}
            </button>
          ))}
        </div>

        <ol className="flex flex-col gap-3">
          {list.map((r) => {
            const q = byN.get(r.n);
            if (!q) return null;
            const compact = numbersOnly(q);
            return (
              <li key={r.n} className={`card rounded-2xl border-l-4 p-4 ${r.correct ? "border-l-free" : "border-l-margin"}`}>
                <p className="mb-2 text-xs font-extrabold text-ink-2">{fill(strings.practiceQuestion, { n: r.n })}</p>
                <div className="mcq-html text-[15px]" dangerouslySetInnerHTML={{ __html: q.html }} />
                <ul className={`mt-3 gap-1.5 ${compact ? "flex flex-wrap" : `grid ${OPTION_GRID[q.layout]}`}`}>
                  {q.options.map((o) => {
                    const isAnswer = r.answer === "0" || o.key === r.answer;
                    const isYours = o.key === r.your;
                    return (
                      <li
                        key={o.key}
                        className={`flex min-w-0 gap-2 rounded-xl border p-2 text-sm ${
                          isAnswer ? "border-free bg-free-tint" : isYours ? "border-margin bg-margin/10" : "border-line"
                        }`}
                      >
                        <span className="shrink-0 font-bold">({o.key})</span>
                        {!compact && <div className="mcq-html min-w-0" dangerouslySetInnerHTML={{ __html: o.html }} />}
                        {isAnswer ? <Check aria-hidden size={16} className="ml-auto shrink-0 text-free" /> : isYours ? <X aria-hidden size={16} className="ml-auto shrink-0 text-margin" /> : null}
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-sm font-semibold">
                  <span className={r.correct ? "text-free" : "text-margin"}>{r.your ? fill(strings.practiceYourAnswer, { k: r.your }) : strings.practiceNoAnswer}</span>
                  {!r.correct && r.answer !== "0" ? <span className="ml-3 text-free">{fill(strings.practiceCorrectAnswer, { k: r.answer })}</span> : null}
                </p>
                {r.explanation ? (
                  <div className="mt-3 rounded-xl bg-paper p-3">
                    <p className="mb-1 text-xs font-extrabold text-ink-2">{strings.practiceExplanation}</p>
                    <div className="mcq-html text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: r.explanation }} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  // ── Running / submitting ───────────────────────────────────────────────────────────────────
  const s = attempt;
  if (!s) return null;
  const idx = Math.min(Math.max(s.current, 0), total - 1);
  const q = questions[idx];
  const compact = numbersOnly(q);
  const answered = Object.keys(s.answers).filter((n) => byN.has(Number(n))).length;
  const unanswered = total - answered;
  const flagged = s.flags.includes(q.n);
  const tone = clockTone(msLeft);
  const go = (i: number) => {
    update((p) => ({ ...p, current: Math.min(Math.max(i, 0), total - 1) }));
  };
  const pick = (key: string) => update((p) => ({ ...p, answers: { ...p.answers, [String(q.n)]: key } }));
  const toggleFlag = () => update((p) => ({ ...p, flags: p.flags.includes(q.n) ? p.flags.filter((n) => n !== q.n) : [...p.flags, q.n] }));

  const palette = (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
        {questions.map((x, i) => {
          const a = s.answers[String(x.n)] != null;
          const f = s.flags.includes(x.n);
          return (
            <button
              key={x.n}
              type="button"
              onClick={() => {
                go(i);
                (document.getElementById(paletteId) as (HTMLElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
              }}
              aria-label={`${fill(strings.practiceQuestion, { n: x.n })}${a ? ` — ${strings.practiceLegendAnswered}` : ""}${f ? ` — ${strings.practiceFlagged}` : ""}`}
              aria-current={i === idx ? "step" : undefined}
              className={`relative grid h-10 place-items-center rounded-lg border text-sm font-bold tabular-nums ${
                a ? "border-ink bg-ink text-white" : "border-line bg-card text-ink"
              } ${i === idx ? "ring-2 ring-focus ring-offset-1" : ""}`}
            >
              {x.n}
              {f ? <span aria-hidden className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-card bg-paid" /> : null}
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
        <span className="flex items-center gap-1">
          <span aria-hidden className="size-3 rounded bg-ink" /> {strings.practiceLegendAnswered}
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="size-3 rounded border border-line bg-card" /> {strings.practiceLegendUnanswered}
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="size-3 rounded-full bg-paid" /> {strings.practiceFlagged}
        </span>
      </p>
    </div>
  );

  return (
    <div className="practice">
      {/* Sticky bar: countdown (amber ≤ 10 min, red ≤ 2 min), answered count, palette, Submit. */}
      <div className="practice-bar sticky top-14 z-10 -mx-4 mb-3 flex items-center gap-2 border-b border-line bg-paper/90 px-4 py-2 backdrop-blur-md lg:top-16 lg:-mx-8 lg:px-8">
        <span
          role="timer"
          data-practice-clock
          aria-label={strings.practiceTimeLeft}
          className={`flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-lg font-extrabold tabular-nums ${
            tone === "danger" ? "bg-margin text-white" : tone === "warn" ? "bg-paid-tint text-paid" : "bg-card text-ink"
          }`}
        >
          <Clock aria-hidden size={16} />
          {formatClock(msLeft)}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-2 tabular-nums">{fill(strings.practiceAnswered, { n: answered, total })}</span>
        <button
          type="button"
          popoverTarget={paletteId}
          aria-label={strings.practicePalette}
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-card text-ink lg:hidden"
        >
          <LayoutGrid aria-hidden size={18} />
        </button>
        <button
          type="button"
          popoverTarget={confirmId}
          disabled={phase === "submitting"}
          className="btn-primary flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-bold disabled:opacity-60"
        >
          {phase === "submitting" ? <Spinner size={16} /> : <Send aria-hidden size={15} />}
          {strings.practiceSubmit}
        </button>
      </div>

      {phase === "submitting" ? (
        <p role="status" className="mb-3 rounded-xl bg-card p-3 text-center text-sm font-semibold">
          {msLeft <= 0 ? strings.practiceTimeUp : strings.practiceSubmitting}
        </p>
      ) : null}
      {message ? (
        <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-margin/10 p-3 text-sm text-margin">
          {message}
          <button type="button" onClick={() => submit(s)} className="min-h-10 rounded-lg bg-margin px-3 font-bold text-white">
            {strings.practiceSubmit}
          </button>
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section
          ref={questionRef}
          className="card min-w-0 scroll-mt-32 rounded-2xl p-4 sm:p-6"
          aria-label={fill(strings.practiceQuestion, { n: q.n })}
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - touch.current.x;
            const dy = e.changedTouches[0].clientY - touch.current.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? idx + 1 : idx - 1);
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-ink-2">
              {fill(strings.practiceQuestion, { n: q.n })} <span className="font-semibold">/ {total}</span>
            </h2>
            <button
              type="button"
              aria-pressed={flagged}
              onClick={toggleFlag}
              className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${flagged ? "border-paid bg-paid-tint text-paid" : "border-line text-ink-2"}`}
            >
              <Flag aria-hidden size={14} />
              {flagged ? strings.practiceFlagged : strings.practiceFlag}
            </button>
          </div>
          <div data-practice-question className="mcq-html text-[15px] leading-relaxed sm:text-base" dangerouslySetInnerHTML={{ __html: q.html }} />
          <div role="radiogroup" aria-label={fill(strings.practiceQuestion, { n: q.n })} className={`mt-4 gap-2 ${compact ? "flex flex-wrap" : `grid ${OPTION_GRID[q.layout]}`}`}>
            {q.options.map((o) => {
              const on = s.answers[String(q.n)] === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={phase === "submitting"}
                  onClick={() => pick(o.key)}
                  className={`flex min-h-12 gap-2 rounded-xl border-2 text-sm transition-colors duration-100 ${compact ? "min-w-11 max-w-20 flex-1 items-center justify-center font-bold" : "min-w-0 items-start p-2.5 text-left"} ${
                    on ? "border-ink bg-ink/5 font-semibold" : "border-line bg-card hover:border-ink/40"
                  }`}
                >
                  {compact ? `(${o.key})` : <>
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${on ? "bg-ink text-white" : "bg-ink/8"}`}>{o.key}</span>
                    <span className="mcq-html min-w-0 flex-1 pt-0.5" dangerouslySetInnerHTML={{ __html: o.html }} />
                  </>}
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex items-center justify-between gap-2">
            <button type="button" disabled={idx === 0} onClick={() => go(idx - 1)} className="flex min-h-11 items-center gap-1 rounded-xl border border-line bg-card px-3 text-sm font-bold disabled:opacity-40">
              <ChevronLeft aria-hidden size={18} />
              {strings.practicePrev}
            </button>
            <button
              type="button"
              disabled={idx === total - 1}
              onClick={() => go(idx + 1)}
              className="btn-primary flex min-h-11 items-center gap-1 rounded-xl px-4 text-sm font-bold disabled:opacity-40"
            >
              {strings.practiceNext}
              <ChevronRight aria-hidden size={18} />
            </button>
          </div>
        </section>

        <aside className="hidden lg:block">
          <div className="card sticky top-32 rounded-2xl p-4">
            <h2 className="mb-3 text-sm font-extrabold">{strings.practicePalette}</h2>
            {palette}
          </div>
        </aside>
      </div>

      {/* Phones: the palette as a bottom sheet. */}
      <div id={paletteId} popover="auto" role="dialog" aria-label={strings.practicePalette} className="bottom-sheet m-0 flex-col gap-3 border border-line bg-card p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">{strings.practicePalette}</h2>
          <button type="button" popoverTarget={paletteId} popoverTargetAction="hide" aria-label={strings.close} className="grid size-10 place-items-center rounded-full text-ink-2">
            <X aria-hidden size={18} />
          </button>
        </div>
        {palette}
      </div>

      {/* Submit confirmation (also a sheet on phones, a small panel on desktop). */}
      <div id={confirmId} popover="auto" role="dialog" aria-label={strings.practiceSubmit} className="bottom-sheet m-0 flex-col gap-3 border border-line bg-card p-5 shadow-xl">
        <p className="text-base font-bold">{unanswered > 0 ? fill(strings.practiceConfirmSubmit, { n: unanswered }) : strings.practiceConfirmAll}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            popoverTarget={confirmId}
            popoverTargetAction="hide"
            data-practice-confirm
            onClick={() => void submit(s)}
            className="btn-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold"
          >
            <Send aria-hidden size={16} />
            {strings.practiceSubmit}
          </button>
          <button type="button" popoverTarget={confirmId} popoverTargetAction="hide" className="min-h-12 flex-1 rounded-xl border border-line bg-card px-4 text-sm font-bold">
            {strings.practiceKeepGoing}
          </button>
        </div>
      </div>
      <p className="sr-only">{title}</p>
    </div>
  );
}
