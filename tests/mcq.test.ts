import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { formatClock, clockTone, peekAttempt, remainingMs, startCountdown } from "@/lib/mcq/clock";
import { canPublish, draftFromHtml, draftFromJson, hasErrors } from "@/lib/mcq/draft";
import { gradeAttempt } from "@/lib/mcq/grade";
import { dataImageSrcs, sanitizeHtml } from "@/lib/mcq/html";
import { jsonPathLines, lineForPath } from "@/lib/mcq/jsonLocate";
import { signAttempt, verifyAttempt } from "@/lib/mcq/token";
import { practiceSubmitSchema } from "@/lib/validation/mcq.schema";

const OPTS = { imageOrigins: ["https://files.example.com"] };
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("sanitizeHtml", () => {
  const s = (html: string) => sanitizeHtml(html, { idPrefix: "q1-", imageOrigins: OPTS.imageOrigins, allowDataImages: true }).html;

  it("keeps the allowed rich text and drops everything else", () => {
    expect(s("<p>H<sub>2</sub>O <b>x</b><sup>2</sup><br/>ok</p>")).toBe("<p>H<sub>2</sub>O <b>x</b><sup>2</sup><br>ok</p>");
    expect(s('<p onclick="alert(1)">a<script>alert(1)</script>b<style>p{}</style></p>')).toBe("<p>ab</p>");
    expect(s('<a href="javascript:alert(1)">link</a>')).toBe("link");
    expect(s("<iframe src=//evil></iframe><object>x</object>t")).toBe("t");
    expect(s("<p>1 &lt; 2 &amp; <b>3</b></p>")).toBe("<p>1 &lt; 2 &amp; <b>3</b></p>");
    expect(s("<p>\\(x^2\\)</p>")).toBe("<p>\\(x^2\\)</p>"); // KaTeX text stays text
  });

  it("allows inline SVG figures, prefixes ids and keeps only local url(#…) refs", () => {
    const out = s('<svg viewbox="0 0 10 10" onload="x()"><defs><marker id="ar"><path d="M0 0"/></marker></defs><path marker-end="url(#ar)" fill="url(https://evil/x)" d="M1 1"/><foreignObject><p>x</p></foreignObject><use href="#ar"/></svg>');
    expect(out).toContain('<marker id="q1-ar">');
    expect(out).toContain('marker-end="url(#q1-ar)"');
    expect(out).not.toMatch(/onload|evil|foreignObject|<use/i);
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it("images: data: and our own origin only; style width becomes an attribute", () => {
    const r = sanitizeHtml(`<img src="${PNG}" style="width:170px;background:#fff"><img src="https://evil.com/x.png"><img src="https://files.example.com/mcq/a.png">`, {
      idPrefix: "q1-",
      imageOrigins: OPTS.imageOrigins,
      allowDataImages: true,
    });
    expect(r.dataImages).toBe(1);
    expect(r.droppedImages).toBe(1);
    expect(r.html).toContain('width="170"');
    expect(r.html).not.toContain("style");
    expect(r.html).toContain("https://files.example.com/mcq/a.png");
    expect(dataImageSrcs(r.html)).toEqual([PNG]);
  });
});

describe("JSON upload", () => {
  const good = {
    durationSec: 3600,
    questions: [
      { n: 1, text: "<p>2+2?</p>", options: ["3", "4", "5"].map((t, i) => ({ key: String(i + 1), text: t })), answer: "2", explanation: "<p>four</p>" },
      { n: 2, text: "Pick", options: [{ key: "1", text: "a" }, { key: "2", text: "b" }], answer: "1", image: "q2.png" },
    ],
  };

  it("parses, resolves uploaded images and sanitises", () => {
    const d = draftFromJson(JSON.stringify(good, null, 2), { "q2.png": PNG }, OPTS);
    expect(hasErrors(d)).toBe(false);
    expect(d.durationSec).toBe(3600);
    expect(d.questions[1].html).toContain(PNG);
    expect(canPublish(d)).toBe(true);
  });

  it("reports schema errors with the line they are on", () => {
    const bad = structuredClone(good) as unknown as { questions: Record<string, unknown>[] };
    bad.questions[1].answer = "x";
    bad.questions[1].colour = "red";
    const text = JSON.stringify(bad, null, 2);
    const d = draftFromJson(text, {}, OPTS);
    expect(hasErrors(d)).toBe(true);
    const lines = text.split("\n");
    const answerIssue = d.issues.find((i) => i.message.startsWith("questions.1.answer"));
    expect(answerIssue?.line).toBeDefined();
    expect(lines[answerIssue!.line! - 1]).toContain('"answer": "x"');
    expect(d.issues.some((i) => /colour/.test(i.message))).toBe(true);
  });

  it("reports JSON syntax errors with a line", () => {
    const d = draftFromJson('{\n  "questions": [\n    {,}\n  ]\n}', {}, OPTS);
    expect(d.issues[0].level).toBe("error");
    expect(d.issues[0].line).toBe(3);
  });

  it("flags answers that are not an option, duplicates and missing answers", () => {
    const d = draftFromJson(
      JSON.stringify({
        questions: [
          { n: 1, text: "a", options: [{ key: "1", text: "x" }, { key: "2", text: "y" }], answer: "3" },
          { n: 1, text: "b", options: [{ key: "1", text: "x" }, { key: "2", text: "y" }] },
        ],
      }),
      {},
      OPTS,
    );
    const msgs = d.issues.map((i) => i.message).join("\n");
    expect(msgs).toMatch(/answer \(3\) is not one of its options/);
    expect(msgs).toMatch(/Q1 appears twice/);
    expect(msgs).toMatch(/has no answer/);
    expect(canPublish(d)).toBe(false);
  });

  it("jsonPathLines finds nested paths", () => {
    const text = '{\n "a": [\n  1,\n  {"b": 2}\n ]\n}';
    expect(lineForPath(jsonPathLines(text), ["a", 1, "b"])).toBe(4);
  });
});

describe("standardized HTML", () => {
  const mini = `<html><body><section class="top"><h1>2021 — Physics I</h1></section>
  <article class="q" id="q1"><header class="qh"><span class="qno">1</span></header>
   <div class="stem"><p>Stem <b>one</b></p></div>
   <ol class="opts o-5"><li><span class="on">(1)</span><span class="ot">A</span></li><li class="ok"><span class="on">(2)</span><span class="ot">B</span></li></ol>
   <div class="answer"><span class="lbl">Answer</span><span class="badge">(2)</span></div>
   <section class="ex"><h3>Explanation</h3><p>Because.</p></section></article>
  <article class="q" id="q2"><header class="qh"><span class="qno">2</span></header><div class="stem"><p>Two</p></div>
   <ol class="opts o-fig"><li><span class="on">(1)</span><span class="ot"><svg viewbox="0 0 1 1"><path d="M0 0"/></svg></span></li><li><span class="on">(2)</span><span class="ot">y</span></li></ol>
   <div class="answer"><span class="badge">(1)</span></div></article></body></html>`;

  it("parses stem, options, marked answer, explanation and layout", () => {
    const d = draftFromHtml(mini, OPTS);
    expect(hasErrors(d)).toBe(false);
    expect(d.yearHint).toBe(2021);
    const [q1, q2] = d.questions;
    expect(q1).toMatchObject({ n: 1, answer: "2", layout: "row", html: "<p>Stem <b>one</b></p>", explanation: "<p>Because.</p>" });
    expect(q1.options.map((o) => o.key)).toEqual(["1", "2"]);
    expect(q2.answer).toBe("1"); // from the badge when no li.ok
    expect(q2.layout).toBe("figure");
    expect(q2.options[0].html).toContain("<svg");
  });

  it("rejects HTML that is not the template", () => {
    expect(hasErrors(draftFromHtml("<p>hello</p>", OPTS))).toBe(true);
  });

  const real = ["../elaboration test/2021/2021-physics-mcq.html", "elaborations/2021/2021-physics-mcq.html"].map((p) => resolve(process.cwd(), p)).find(existsSync);
  it.skipIf(!real)("parses the owner's 2021 standardized file: 50 questions, all answered", () => {
    const d = draftFromHtml(readFileSync(real!, "utf8"), OPTS);
    expect(hasErrors(d)).toBe(false);
    expect(d.questions).toHaveLength(50);
    expect(d.questions.map((q) => q.n)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(canPublish(d)).toBe(true);
    expect(d.questions[0].answer).toBe("2");
    expect(d.questions[8].layout).toBe("figure");
    expect(d.questions.every((q) => q.options.length === 5)).toBe(true);
    expect(d.questions.filter((q) => q.explanation).length).toBe(50);
    const all = d.questions.map((q) => q.html + q.options.map((o) => o.html).join("") + (q.explanation ?? "")).join("");
    expect(all).not.toMatch(/<script|onclick|style=/i);
    expect(dataImageSrcs(all).length).toBeGreaterThan(0);
    expect(d.issues.filter((i) => i.level === "warning" && /no answer/.test(i.message))).toHaveLength(0);
  });
});

describe("grading", () => {
  const qs = [
    { n: 1, answer: "2", marks: 1, explanation: "<p>e</p>" },
    { n: 2, answer: "1", marks: 1 },
    { n: 3, answer: "4", marks: 2 },
  ];
  it("scores right / wrong / unanswered and ignores unknown numbers", () => {
    const r = gradeAttempt(qs, { "1": "2", "2": "3", "99": "1" }, { startedAt: 0, submittedAt: 600_000, durationSec: 7200 });
    expect(r).toMatchObject({ score: 1, total: 4, correct: 1, wrong: 1, unanswered: 1, percent: 25, timeUsedSec: 600, overtime: false });
    expect(r.review[0]).toMatchObject({ n: 1, your: "2", answer: "2", correct: true, explanation: "<p>e</p>" });
    expect(r.review[1]).toMatchObject({ your: "3", correct: false });
  });
  it("caps time used and marks overtime past the grace period", () => {
    const r = gradeAttempt(qs, {}, { startedAt: 0, submittedAt: 7200_000 + 200_000, durationSec: 7200 });
    expect(r.timeUsedSec).toBe(7200);
    expect(r.overtime).toBe(true);
  });
});

describe("attempt token", () => {
  const secret = "x".repeat(40);
  it("round-trips and refuses tampering, other sets and stale tokens", () => {
    const { token, claims } = signAttempt("a".repeat(24), 7200, secret, 1_000_000);
    expect(verifyAttempt(token, "a".repeat(24), secret, 1_000_500)).toEqual(claims);
    expect(verifyAttempt(token, "b".repeat(24), secret, 1_000_500)).toBeNull();
    expect(verifyAttempt(token, "a".repeat(24), "y".repeat(40), 1_000_500)).toBeNull();
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...claims, t: 0 })).toString("base64url");
    expect(verifyAttempt(`${forged}.${sig}`, "a".repeat(24), secret, 1_000_500)).toBeNull();
    expect(verifyAttempt(`${body}.${sig}`, "a".repeat(24), secret, 1_000_000 + 25 * 3600_000)).toBeNull();
    expect(peekAttempt(token)).toEqual({ t: 1_000_000, d: 7200 });
  });
});

describe("countdown", () => {
  afterEach(() => vi.useRealTimers());

  it("formats and colours the clock", () => {
    expect(formatClock(7200_000)).toBe("2:00:00");
    expect(formatClock(65_000)).toBe("01:05");
    expect(clockTone(11 * 60_000)).toBe("normal");
    expect(clockTone(10 * 60_000)).toBe("warn");
    expect(clockTone(2 * 60_000)).toBe("danger");
    expect(remainingMs(0, 10, 4000, 1000)).toBe(5000);
  });

  it("auto-submits exactly once when time runs out (fake clock)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const onExpire = vi.fn();
    const ticks: number[] = [];
    startCountdown({ startedAt: 0, durationSec: 3, onTick: (ms) => ticks.push(ms), onExpire });
    vi.advanceTimersByTime(2000);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(onExpire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(ticks.at(-1)).toBe(0);
  });

  it("expires immediately when the tab wakes after the end", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const onExpire = vi.fn();
    startCountdown({ startedAt: 0, durationSec: 5, onTick: () => {}, onExpire });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});

describe("submit schema", () => {
  it("accepts number → key answers only", () => {
    expect(practiceSubmitSchema.safeParse({ token: "t".repeat(30), answers: { "1": "3" } }).success).toBe(true);
    expect(practiceSubmitSchema.safeParse({ token: "t".repeat(30), answers: { $where: "1" } }).success).toBe(false);
    expect(practiceSubmitSchema.safeParse({ token: "t".repeat(30), answers: { "1": "<b>" } }).success).toBe(false);
  });
});
