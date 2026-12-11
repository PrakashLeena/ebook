/**
 * "Interactive MCQ HTML" import (docs/20 U4). Pure + browser-safe (no server-only).
 *
 * The file keeps its questions in `const Q=[…]` whose `d` / `o[]` are produced by the file's own
 * JavaScript, so they can only be read by RUNNING it. The server never runs uploaded JavaScript
 * (node:vm is not a security boundary): the admin's browser runs it in a locked iframe
 * (interactiveSandbox.ts), posts plain JSON back, and this module validates that message and
 * converts it to the existing upload JSON + images record. The server then re-parses and
 * re-sanitises exactly as for any other upload.
 */
import { z } from "zod";

import { MCQ_MAX_QUESTIONS } from "@/shared/mcq";
import { MCQ_IMAGE_MAX_CHARS, MCQ_IMAGES_MAX } from "@/lib/validation/mcq.schema";

import { INTERACTIVE_RE } from "./draft";
import { findAll, hasClass, parseHtml } from "./html";

/** True when the HTML has no `.q` blocks (the static template) but defines `const Q=[`. */
export function isInteractiveMcqHtml(source: string): boolean {
  if (!INTERACTIVE_RE.test(source)) return false;
  const blocks = findAll(parseHtml(source), (e) => hasClass(e, "q") && (e.tag === "article" || e.tag === "section" || e.tag === "div"));
  return blocks.length === 0;
}

const big = z.string().max(2_000_000);

/** What the sandbox may send back. Anything else is ignored. */
export const sandboxMessageSchema = z.union([
  z
    .object({
      ok: z.literal(true),
      title: z.string().max(500),
      questions: z
        .array(
          z
            .object({
              n: z.number().int().min(1).max(MCQ_MAX_QUESTIONS),
              text: big,
              diagram: big,
              options: z.array(big).min(1).max(9),
              answerIndex: z.number().int().min(0).max(8).nullable(),
              explanation: big,
              widget: z.boolean().optional(),
            })
            .strict(),
        )
        .min(1)
        .max(MCQ_MAX_QUESTIONS),
    })
    .strict(),
  z.object({ ok: z.literal(false), error: z.string().max(500) }).strict(),
]);
export type SandboxMessage = z.infer<typeof sandboxMessageSchema>;

/** Accept a message only from the sandbox iframe's own window, and only with the expected shape. */
export function acceptSandboxMessage(event: { source: unknown; data: unknown }, iframeWindow: unknown): SandboxMessage | null {
  if (!iframeWindow || event.source !== iframeWindow) return null;
  const parsed = sandboxMessageSchema.safeParse(event.data);
  return parsed.success ? parsed.data : null;
}

export type InteractiveConversion = {
  /** Text of the existing upload JSON (format "json"). */
  json: string;
  /** `img-N.ext` → data: URL, for the existing `images` field. */
  images: Record<string, string>;
  questions: number;
  widgets: number;
  /** Problems found before sending (too many / too large images); sending would be refused. */
  problems: string[];
};

const DATA_IMAGE_G = /data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+/g;

export function interactiveToJson(msg: Extract<SandboxMessage, { ok: true }>): InteractiveConversion {
  const images: Record<string, string> = {};
  const byData = new Map<string, string>();
  const problems: string[] = [];
  const rename = (html: string) =>
    html.replace(DATA_IMAGE_G, (data, type: string) => {
      let name = byData.get(data);
      if (!name) {
        name = `img-${byData.size + 1}.${type.toLowerCase() === "jpeg" ? "jpg" : type.toLowerCase()}`;
        byData.set(data, name);
        images[name] = data;
        if (data.length > MCQ_IMAGE_MAX_CHARS) problems.push(`${name} is too large (max ~1 MB per image)`);
      }
      return name;
    });

  const questions = msg.questions.map((q) => ({
    n: q.n,
    text: rename(q.text + q.diagram),
    options: q.options.map((o, i) => ({ key: String(i + 1), text: rename(o) })),
    ...(q.answerIndex != null && q.answerIndex < q.options.length ? { answer: String(q.answerIndex + 1) } : {}),
    ...(q.explanation ? { explanation: rename(q.explanation) } : {}),
  }));
  if (byData.size > MCQ_IMAGES_MAX) problems.push(`${byData.size} images found; at most ${MCQ_IMAGES_MAX} are allowed`);
  const title = msg.title.replace(/\s+/g, " ").trim().slice(0, 300);
  return {
    json: JSON.stringify({ ...(title ? { title: { en: title } } : {}), questions }),
    images,
    questions: questions.length,
    widgets: msg.questions.filter((q) => q.widget).length,
    problems,
  };
}
