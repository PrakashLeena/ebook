/**
 * Checks and rewrites for uploaded elaboration HTML (docs/15 P1.3, docs/14 R4). Pure (unit-tested).
 *
 * The page is served later from our own origin inside a sandboxed iframe with a strict CSP, so
 * the checks here are about giving the admin a clear error up front, not the only defence:
 *  - no external `<script src>` (the page must be self-contained), no `<iframe>` / `<frame>` /
 *    `<object>` / `<embed>`;
 *  - no `<form action>` to another host;
 *  - no `fetch()` / `XMLHttpRequest.open()` to an absolute URL.
 * Google Fonts `<link>` tags are allowed (the frame CSP lets fonts.googleapis.com / gstatic in).
 */

export const AUDIO_PLACEHOLDER = "{{AUDIO_URL}}";

export type HtmlProblem = { line: number; rule: string; text: string };

const RULES: { rule: string; re: RegExp }[] = [
  { rule: "External <script src> is not allowed — put the script inline", re: /<script\b[^>]*\bsrc\s*=/gi },
  { rule: "<iframe> / embedded pages are not allowed", re: /<(?:iframe|frame|object|embed)\b/gi },
  { rule: "<form action> to another site is not allowed", re: /<form\b[^>]*\baction\s*=\s*["']?\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/gi },
  { rule: "fetch() to an absolute URL is not allowed", re: /\bfetch\s*\(\s*[`'"]\s*(?:https?:)?\/\//gi },
  { rule: "XMLHttpRequest to an absolute URL is not allowed", re: /\.open\s*\(\s*[`'"][A-Za-z]+[`'"]\s*,\s*[`'"]\s*(?:https?:)?\/\//gi },
];

/** 1-based line number of a character offset. */
const lineAt = (text: string, index: number) => {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
};

/** Every offending line (rule + trimmed source line), in document order. */
export function inspectElaborationHtml(html: string): HtmlProblem[] {
  const lines = html.split("\n");
  const out: HtmlProblem[] = [];
  for (const { rule, re } of RULES) {
    re.lastIndex = 0;
    for (let m = re.exec(html); m; m = re.exec(html)) {
      const line = lineAt(html, m.index);
      out.push({ line, rule, text: (lines[line - 1] ?? "").trim().slice(0, 160) });
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

/** Human-readable error listing the offending lines (at most `max`). */
export function describeHtmlProblems(problems: HtmlProblem[], max = 8): string {
  const shown = problems.slice(0, max).map((p) => `line ${p.line}: ${p.rule} — ${p.text}`);
  const more = problems.length > max ? `; …and ${problems.length - max} more` : "";
  return `The HTML can't be used: ${shown.join("; ")}${more}`;
}

/** Strict UTF-8 decode (null if the bytes are not valid UTF-8). A BOM is dropped. */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return null;
  }
}

/** Looks like an HTML document: starts (after whitespace / comments) with a tag, no NUL bytes. */
export function looksLikeHtml(text: string): boolean {
  if (text.includes("\u0000")) return false;
  const start = text.replace(/^\s*(?:<!--[\s\S]*?-->\s*)*/, "").slice(0, 15).toLowerCase();
  return start.startsWith("<!doctype html") || start.startsWith("<html") || start.startsWith("<head") || start.startsWith("<meta");
}

const SRC_ATTR = /(\ssrc\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)/i;

/**
 * Point every `<audio src>` and `<source src>` inside an `<audio>` element at {{AUDIO_URL}} (the
 * frame endpoint swaps in a presigned URL). Returns how many were replaced.
 */
export function withAudioPlaceholder(html: string): { html: string; replaced: number } {
  let replaced = 0;
  const setSrc = (raw: string) => {
    // docs/16 F1: `crossorigin` would make the browser demand CORS from R2 → drop it.
    const tag = raw.replace(/\s+crossorigin(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=[\s/>])/gi, "");
    if (!SRC_ATTR.test(tag)) return tag;
    replaced++;
    return tag.replace(SRC_ATTR, `$1"${AUDIO_PLACEHOLDER}"`);
  };
  const out = html.replace(/<audio\b[^>]*>(?:[\s\S]*?<\/audio\s*>)?/gi, (block) => {
    const open = /^<audio\b[^>]*>/i.exec(block)![0];
    const rest = block.slice(open.length).replace(/<source\b[^>]*>/gi, setSrc);
    return setSrc(open) + rest;
  });
  return { html: out, replaced };
}
