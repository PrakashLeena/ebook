/**
 * Upload → normalised, sanitised MCQ draft (docs/18 S5). Pure (unit-tested).
 *
 * Two inputs give the same draft:
 *  - JSON (mcqJsonSchema), with `image: "q1.png"` names resolved from the images sent alongside;
 *  - the standardized MCQ HTML (`<article class="q">` blocks: `.stem`, `ol.opts > li` with
 *    `.on` "(1)" + `.ot`, the right option marked `li.ok`, `.answer .badge`, `section.ex`).
 * Issues are "error" (cannot be saved) or "warning" (shown in the preview; a question without an
 * answer blocks publishing, see canPublish()).
 */
import { isBlankChoice, MCQ_KEY_RE, MCQ_MAX_QUESTIONS, type McqLayout } from "@/shared/mcq";
import { mcqJsonSchema } from "@/lib/validation/mcq.schema";

import { byClass, byTag, findAll, findFirst, type HtmlElement, hasClass, innerHtml, parseHtml, sanitizeHtml, textOf } from "./html";
import { jsonPathLines, jsonSyntaxLine, lineForPath } from "./jsonLocate";

export type DraftOption = { key: string; html: string };
export type DraftQuestion = {
  n: number;
  html: string;
  options: DraftOption[];
  answer: string | null;
  explanation?: string;
  marks: number;
  layout: McqLayout;
};
export type McqIssue = { level: "error" | "warning"; message: string; q?: number; line?: number };
export type McqDraft = {
  titleHint?: string;
  yearHint?: number;
  durationSec?: number;
  questions: DraftQuestion[];
  issues: McqIssue[];
};

export type DraftOptions = { imageOrigins: string[] };

/** Where the owner reads about the accepted file types (repo path; shown in error messages). */
export const MCQ_GUIDE = "docs/MCQ-PRACTICE-GUIDE.md";
/** The Interactive MCQ HTML keeps all its questions in `const Q=[ … ]` (extracted in the browser). */
export const INTERACTIVE_RE = /\bconst\s+Q\s*=\s*\[/;

const clean = (html: string, n: number, opts: DraftOptions, issues: McqIssue[], where: string) => {
  const r = sanitizeHtml(html, { idPrefix: `q${n}-`, imageOrigins: opts.imageOrigins, allowDataImages: true });
  if (r.droppedImages) issues.push({ level: "warning", q: n, message: `Q${n} ${where}: ${r.droppedImages} image(s) removed (only uploaded images are allowed)` });
  return r.html;
};

/**
 * Swap `<img src="img-1.png">` names for the matching uploaded data: URL (text, options, explanation).
 * A name that is neither uploaded nor a data:/http(s) URL is reported (the sanitizer then drops it).
 */
function resolveNamedImages(html: string, images: Record<string, string>, n: number, issues: McqIssue[]): string {
  return html.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']*)\2/gi, (all, head: string, quote: string, src: string) => {
    if (/^(data:|https?:)/i.test(src)) return all;
    const url = images[src];
    if (url) return `${head}${quote}${url}${quote}`;
    issues.push({ level: "warning", q: n, message: `Q${n}: image "${src}" was not uploaded` });
    return all;
  });
}

/** Shared checks after either parser: numbering, duplicates, answers, empty options. */
function check(questions: DraftQuestion[], issues: McqIssue[], expectExplanations = true, visualQuestions = new Set<number>()) {
  if (questions.length === 0) issues.push({ level: "error", message: "No questions found" });
  if (questions.length > MCQ_MAX_QUESTIONS) issues.push({ level: "error", message: `At most ${MCQ_MAX_QUESTIONS} questions` });
  const seen = new Set<number>();
  for (const q of questions) {
    if (seen.has(q.n)) issues.push({ level: "error", q: q.n, message: `Q${q.n} appears twice` });
    seen.add(q.n);
    const keys = q.options.map((o) => o.key);
    if (new Set(keys).size !== keys.length) issues.push({ level: "error", q: q.n, message: `Q${q.n} has duplicate option keys` });
    if (q.options.length < 2) issues.push({ level: "error", q: q.n, message: `Q${q.n} has fewer than 2 options` });
    if (q.answer == null) issues.push({ level: "warning", q: q.n, message: `Q${q.n} has no answer` });
    else if (q.answer !== "0" && !keys.includes(q.answer)) issues.push({ level: "error", q: q.n, message: `Q${q.n}: answer (${q.answer}) is not one of its options` });
    if (!q.html) issues.push({ level: "error", q: q.n, message: `Q${q.n} has no question text` });
    for (const o of q.options) if (!o.html && !visualQuestions.has(q.n)) issues.push({ level: "warning", q: q.n, message: `Q${q.n} option (${o.key}) is empty` });
    if (expectExplanations && !q.explanation) issues.push({ level: "warning", q: q.n, message: `Q${q.n} has no explanation` });
  }
  const sorted = [...seen].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) issues.push({ level: "warning", message: `Numbering jumps from Q${sorted[i - 1]} to Q${sorted[i]}` });
  }
  questions.sort((a, b) => a.n - b.n);
}

// ── JSON ─────────────────────────────────────────────────────────────────────────────────────

export function draftFromJson(text: string, images: Record<string, string>, opts: DraftOptions): McqDraft {
  const issues: McqIssue[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return { questions: [], issues: [{ level: "error", line: jsonSyntaxLine(text, err), message: `Not valid JSON: ${err instanceof Error ? err.message : "syntax error"}` }] };
  }
  const parsed = mcqJsonSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = jsonPathLines(text);
    return {
      questions: [],
      issues: parsed.error.issues.slice(0, 50).map((i) => ({
        level: "error" as const,
        line: lineForPath(lines, i.path as (string | number)[]),
        message: `${i.path.join(".") || "file"}: ${i.message}`,
      })),
    };
  }
  const data = parsed.data;
  const questions: DraftQuestion[] = data.questions.map((q) => {
    let html = resolveNamedImages(q.text, images, q.n, issues);
    if (q.image) {
      const src = q.image.startsWith("data:image/") ? q.image : images[q.image];
      if (src) html += `<figure><img src="${src}" alt=""></figure>`;
      else issues.push({ level: "warning", q: q.n, message: `Q${q.n}: image "${q.image}" was not uploaded` });
    }
    return {
      n: q.n,
      html: clean(html, q.n, opts, issues, "text"),
      options: q.options.map((o) => ({ key: o.key, html: clean(resolveNamedImages(o.text, images, q.n, issues), q.n, opts, issues, `option ${o.key}`) })),
      answer: q.answer ?? null,
      explanation: q.explanation ? clean(resolveNamedImages(q.explanation, images, q.n, issues), q.n, opts, issues, "explanation") || undefined : undefined,
      marks: q.marks ?? 1,
      layout: q.layout ?? (q.options.some((o) => /<(svg|img)\b/i.test(o.text)) ? "figure" : "list"),
    };
  });
  check(questions, issues);
  return { titleHint: data.title?.en, durationSec: data.durationSec, questions, issues };
}

// ── Standardized HTML ────────────────────────────────────────────────────────────────────────

const LAYOUTS: [string, McqLayout][] = [
  ["o-5", "row"],
  ["o-3", "grid"],
  ["o-1", "list"],
  ["o-fig", "figure"],
];

/** "(3)" / "3" / "(c)" → "3" / "c". */
const keyOf = (s: string) => {
  const m = /^\s*\(?\s*([0-9a-hA-H])\s*\)?\s*\.?\s*$/.exec(s);
  return m && MCQ_KEY_RE.test(m[1]) ? m[1] : null;
};

/** .aval may repeat the selected text or equation after the numbered prefix. */
function answerKey(raw: string): string | null {
  if (/^all options accepted\b/i.test(raw)) return "0";
  const prefix = /^\(\s*([0-9])\s*\)|^([0-9])(?=\s|$)/.exec(raw);
  return prefix ? prefix[1] ?? prefix[2] : keyOf(raw);
}

function questionNumber(el: HtmlElement): number | null {
  const no = findFirst(el, byClass("qno")) ?? findFirst(el, byClass("lbl"));
  const fromNo = no ? parseInt(textOf(no).replace(/\D/g, ""), 10) : NaN;
  if (Number.isInteger(fromNo) && fromNo > 0) return fromNo;
  const fromId = /^q(\d{1,3})$/.exec(el.attrs.id ?? "");
  return fromId ? Number(fromId[1]) : null;
}

export function draftFromHtml(text: string, opts: DraftOptions): McqDraft {
  const issues: McqIssue[] = [];
  const doc = parseHtml(text);
  const visualQuestions = new Set<number>();
  const parents = new Map<HtmlElement, HtmlElement>();
  for (const item of findAll(doc, byClass("item"))) {
    const question = findFirst(item, (e) => hasClass(e, "blk") && hasClass(e, "q"));
    if (question) parents.set(question, item);
  }
  const blocks = parents.size ? [...parents.keys()] : findAll(doc, (e) => hasClass(e, "q") && ["article", "section", "div"].includes(e.tag));
  if (blocks.length === 0) {
    const interactive = INTERACTIVE_RE.test(text);
    return {
      questions: [],
      issues: [
        {
          level: "error",
          message: interactive
            ? `This is an Interactive MCQ HTML file (const Q=[…]). It must be read in the browser, not sent as plain HTML: choose it in the upload form and it is extracted in a sandbox. See ${MCQ_GUIDE}.`
            : `This HTML was not recognised (no <article class="q"> blocks found). Accepted files: (1) standardized static HTML (<article class="q"> blocks), (2) Interactive MCQ HTML (const Q=[…]), (3) JSON. See ${MCQ_GUIDE}.`,
        },
      ],
    };
  }

  const questions: DraftQuestion[] = [];
  blocks.forEach((block, index) => {
    if (block.attrs.id === "key") return;
    const item = parents.get(block);
    const id = item && /^q(\d{1,3})$/.exec(item.attrs.id ?? "");
    const n = id ? Number(id[1]) : questionNumber(block) ?? index + 1;
    const stem = findFirst(block, byClass("stem"));
    const list = findFirst(block, byClass("opts")) ?? findFirst(block, byClass("optblock"));
    const items = list ? ["ol", "ul"].includes(list.tag)
      ? list.children.filter((c): c is HtmlElement => c.type === "el" && c.tag === "li")
      : findAll(list, byClass("opt")) : [];
    const layout = LAYOUTS.find(([cls]) => list && hasClass(list, cls))?.[1] ?? "grid";

    let marked: string | null = null;
    const options: DraftOption[] = [];
    items.forEach((li, i) => {
      const on = findFirst(li, byClass("on"));
      const ot = findFirst(li, byClass("ot"));
      const k = (on && keyOf(textOf(on))) ?? String(i + 1);
      const body = ot ? innerHtml(ot) : innerHtml({ ...li, children: li.children.filter((c) => c !== on) });
      const html = clean(body, n, opts, issues, `option ${k}`);
      options.push({ key: k, html: isBlankChoice(html) ? "" : html });
      if (hasClass(li, "ok")) marked = marked ?? k;
    });

    const compact = findFirst(block, byClass("qt")) && findFirst(block, byClass("ans"));
    const badge = compact ? findFirst(compact, byTag("b")) : findFirst(block, byClass("badge"));
    const badgeKey = badge ? keyOf(textOf(badge)) : null;
    if (marked && badgeKey && marked !== badgeKey) {
      issues.push({ level: "warning", q: n, message: `Q${n}: marked option (${marked}) ≠ answer badge (${badgeKey}) — using (${marked})` });
    }

    const ex = findFirst(block, byClass("ex"));
    const exHtml = ex ? innerHtml({ ...ex, children: ex.children.filter((c) => !(c.type === "el" && /^h[1-6]$/.test(c.tag))) }) : "";

    const answerBlock = item && findFirst(item, (e) => hasClass(e, "blk") && hasClass(e, "a"));
    const value = answerBlock && (findFirst(answerBlock, byClass("aval")) ?? answerBlock);
    const raw = value ? textOf(value).trim() : "";
    const answer = answerKey(raw);
    const visual = options.every((o) => !o.html) && (
      (compact && findFirst(block, byClass("o"))) ||
      findFirst(item ? block : stem ?? block, (e) => hasClass(e, "optblock") || ["svg", "table", "img"].includes(e.tag))
    );
    if (visual) {
      visualQuestions.add(n);
      // The preview and player already render each key as a numbered choice.
      if (!options.length) {
        for (let i = 1; i <= 5; i++) options.push({ key: String(i), html: "" });
      }
    } else if (!list) issues.push({ level: "error", q: n, message: `Q${n}: no options list (ol.opts)` });

    // Retain sibling diagrams and tables, without repeating nested options or copying answers.
    function questionOnly(node: HtmlElement): HtmlElement {
      return { ...node, children: node.children
        .filter((c) => c.type !== "el" || !(hasClass(c, "lbl") || (items.length && c === list)
          || c === compact || (compact && hasClass(c, "el"))))
        .map((c) => c.type === "el" ? questionOnly(c) : c) };
    }
    const question = item || compact ? questionOnly(block) : stem;
    questions.push({
      n,
      html: question ? clean(innerHtml(question), n, opts, issues, "text") : "",
      options,
      answer: answer ?? marked ?? badgeKey,
      explanation: exHtml ? clean(exHtml, n, opts, issues, "explanation") || undefined : undefined,
      marks: 1,
      layout,
    });
  });

  check(questions, issues, parents.size === 0 && !findFirst(doc, byClass("qt")), visualQuestions);
  const header = findFirst(doc, byClass("doc-head"));
  const h1 = (header && findFirst(header, byTag("h1"))) ?? findFirst(doc, byTag("h1"));
  const titleHint = h1 ? textOf(h1).replace(/\s+/g, " ").trim() : undefined;
  const year = /\b(19[89]\d|20\d\d)\b/.exec(titleHint ?? "");
  return { titleHint, yearHint: year ? Number(year[1]) : undefined, questions, issues };
}

/** Errors block saving; a missing answer blocks publishing. */
export const hasErrors = (d: McqDraft) => d.issues.some((i) => i.level === "error");
export const canPublish = (d: Pick<McqDraft, "questions">) => d.questions.length > 0 && d.questions.every((q) => q.answer != null);
