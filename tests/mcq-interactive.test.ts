import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { canPublish, draftFromHtml, draftFromJson, hasErrors } from "@/lib/mcq/draft";

const OPTS = { imageOrigins: ["https://files.example.com"] };
const FIXTURE = readFileSync(resolve(process.cwd(), "tests/fixtures/mcq/interactive-mini.html"), "utf8");

describe("U4 reproduction: the Interactive MCQ HTML is not the standardized template", () => {
  it("draftFromHtml finds no <article class=q> blocks and the upload is refused", () => {
    const d = draftFromHtml(FIXTURE, OPTS);
    expect(hasErrors(d)).toBe(true);
    expect(d.questions).toHaveLength(0);
    // Before the fix the message was: no <article class="q"> blocks found.
    expect(d.issues[0].level).toBe("error");
  });
});

describe("clearer errors", () => {
  it("name the three accepted formats and the guide", () => {
    const m = draftFromHtml("<p>hello</p>", OPTS).issues[0].message;
    expect(m).toMatch(/standardized static HTML/);
    expect(m).toMatch(/Interactive MCQ HTML/);
    expect(m).toMatch(/JSON/);
    expect(m).toMatch(/MCQ-PRACTICE-GUIDE\.md/);
  });
  it("an Interactive file sent as plain html says to use the upload form", () => {
    const m = draftFromHtml(FIXTURE, OPTS).issues[0].message;
    expect(m).toMatch(/Interactive MCQ HTML file/);
    expect(m).toMatch(/MCQ-PRACTICE-GUIDE\.md/);
  });
});

describe("JSON <img src=name> inside text, options and explanation", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  it("resolves names from images and warns about missing ones", () => {
    const json = JSON.stringify({
      questions: [
        {
          n: 1,
          text: '<p>x</p><img src="img-1.png">',
          options: [
            { key: "1", text: '<img src="img-1.png">' },
            { key: "2", text: '<img src="img-9.png">' },
          ],
          answer: "1",
          explanation: "<img src='img-1.png'>",
        },
      ],
    });
    const d = draftFromJson(json, { "img-1.png": PNG }, OPTS);
    expect(d.questions[0].html).toContain(PNG);
    expect(d.questions[0].options[0].html).toContain(PNG);
    expect(d.questions[0].explanation).toContain(PNG);
    expect(d.questions[0].options[1].html).not.toContain("<img");
    expect(d.issues.some((i) => /img-9\.png.*not uploaded/.test(i.message))).toBe(true);
    expect(canPublish(d)).toBe(true);
  });
});

import { acceptSandboxMessage, interactiveToJson, isInteractiveMcqHtml, type SandboxMessage } from "@/lib/mcq/interactive";
import { buildSandboxDoc, EXTRACTOR_SCRIPT, SANDBOX_CSP } from "@/lib/mcq/interactiveSandbox";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const JPG = "data:image/jpeg;base64,/9j/4AAQ";
type Ok = Extract<SandboxMessage, { ok: true }>;
const msg = (over: Partial<Ok["questions"][number]>[] = [{}]): Ok => ({
  ok: true,
  title: "2021 A/L Physics I",
  questions: over.map((o, i) => ({ n: i + 1, text: "T", diagram: "", options: ["a", "b", "c", "d", "e"], answerIndex: 1, explanation: "E", widget: true, ...o })),
});

describe("detection", () => {
  it("interactive = const Q=[ and no .q blocks", () => {
    expect(isInteractiveMcqHtml(FIXTURE)).toBe(true);
    expect(isInteractiveMcqHtml("<p>nothing</p>")).toBe(false);
    expect(isInteractiveMcqHtml('<article class="q"><div class="stem">x</div></article><script>const Q = [</script>')).toBe(false);
  });
});

describe("Interactive → JSON converter", () => {
  it("answerIndex → 1-based key, option keys 1..5, text + diagram joined", () => {
    const c = interactiveToJson(msg([{ text: "Q?", diagram: "<svg></svg>", answerIndex: 4 }, { answerIndex: null }]));
    const j = JSON.parse(c.json) as { questions: { n: number; text: string; answer?: string; options: { key: string }[] }[] };
    expect(j.questions[0]).toMatchObject({ n: 1, text: "Q?<svg></svg>", answer: "5" });
    expect(j.questions[0].options.map((o) => o.key)).toEqual(["1", "2", "3", "4", "5"]);
    expect(j.questions[1].answer).toBeUndefined();
  });

  it("renames data: images to img-N.ext (deduplicated, in text, diagram, options, explanation) and drops widgets", () => {
    const c = interactiveToJson(
      msg([{ text: `<p>x</p>`, diagram: `<img src='${PNG}' style='width:5px'>`, options: [`<img src="${PNG}">`, `<img src="${JPG}">`, "c"], explanation: `<img src='${JPG}'>` }]),
    );
    expect(c.images).toEqual({ "img-1.png": PNG, "img-2.jpg": JPG });
    expect(c.json).not.toContain("base64");
    expect(c.json).toContain("img-1.png");
    expect(c.json).toContain("img-2.jpg");
    expect(c.widgets).toBe(1);
    expect(c.problems).toEqual([]);
  });

  it("reports too many images before sending", () => {
    const many = Array.from({ length: 61 }, (_, i) => `<img src="data:image/png;base64,AAA${"B".repeat(i + 1)}">`);
    const c = interactiveToJson(msg([{ options: many.slice(0, 9), text: many.slice(9).join("") }]));
    expect(c.problems.join(" ")).toMatch(/at most 60/);
  });

  it("full path: fixture → converted JSON → server parser gives 3 answered questions with SVG and image", () => {
    // What the sandbox posts for the fixture (the extractor's output shape, evaluated d/o strings).
    const svg = '<svg viewBox="0 0 120 60" width="120" xmlns="http://www.w3.org/2000/svg"><path d="M10 10h40v40h-40z" fill="none" stroke="currentColor"/></svg>';
    const c = interactiveToJson(
      msg([
        { text: "Q1", diagram: `<img src='${PNG}' style='max-width:100%;width:120px'>`, answerIndex: 1 },
        { text: "Q2", diagram: svg, answerIndex: 0 },
        { text: "Q3", options: [svg, svg, svg, svg, svg], answerIndex: 4 },
      ]),
    );
    const d = draftFromJson(c.json, c.images, OPTS);
    expect(hasErrors(d)).toBe(false);
    expect(d.questions).toHaveLength(3);
    expect(d.questions[0].html).toContain(PNG);
    expect(d.questions[1].html).toContain("<svg");
    expect(d.questions[2].layout).toBe("figure");
    expect(d.questions.map((q) => q.answer)).toEqual(["2", "1", "5"]);
    expect(canPublish(d)).toBe(true);
  });
});

describe("sandbox message gate", () => {
  const win = {};
  const good = msg();
  it("accepts the iframe's own message", () => {
    expect(acceptSandboxMessage({ source: win, data: good }, win)).toEqual(good);
  });
  it("rejects a message from a foreign source (another window / the parent)", () => {
    expect(acceptSandboxMessage({ source: {}, data: good }, win)).toBeNull();
    expect(acceptSandboxMessage({ source: null, data: good }, win)).toBeNull();
    expect(acceptSandboxMessage({ source: win, data: good }, null)).toBeNull();
  });
  it("rejects a wrong shape", () => {
    expect(acceptSandboxMessage({ source: win, data: { ok: true, questions: "x" } }, win)).toBeNull();
    expect(acceptSandboxMessage({ source: win, data: { ...good, extra: 1 } }, win)).toBeNull();
    expect(acceptSandboxMessage({ source: win, data: "hello" }, win)).toBeNull();
  });
});

describe("sandbox document", () => {
  it("puts the CSP meta first in <head> and the extractor last in <body>", () => {
    const doc = buildSandboxDoc(FIXTURE);
    expect(doc.indexOf("Content-Security-Policy")).toBeGreaterThan(doc.indexOf("<head>"));
    expect(doc.indexOf("Content-Security-Policy")).toBeLessThan(doc.indexOf("<meta charset"));
    expect(doc).toContain(SANDBOX_CSP);
    expect(doc.lastIndexOf(EXTRACTOR_SCRIPT)).toBeGreaterThan(doc.lastIndexOf("function w1"));
    expect(doc.trimEnd().endsWith("</body></html>")).toBe(true);
    expect(SANDBOX_CSP).toBe("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:");
    expect(EXTRACTOR_SCRIPT).not.toMatch(/<\/script/i);
  });
  it("handles a file without <head> or </body>", () => {
    const doc = buildSandboxDoc("<script>const Q=[]</script>");
    expect(doc).toMatch(/^<!DOCTYPE html><head><meta http-equiv/);
    expect(doc.endsWith("</script>")).toBe(true);
  });
});
