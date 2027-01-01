import { expect, it } from "vitest";
import { canPublish, draftFromHtml, hasErrors } from "@/lib/mcq/draft";
import { gradeAttempt } from "@/lib/mcq/grade";

it("imports 50 sibling answer blocks, visual choices and all-accepted answers", () => {
  const choices = Array.from({ length: 5 }, (_, i) =>
    `<div class="opt"><span class="on">(${i + 1})</span><div>choice ${i}</div></div>`).join("");
  const html = Array.from({ length: 50 }, (_, i) => `
    <div class="item">
      <div class="blk q"><span class="lbl">Q${i + 1}</span>
        <div class="stem"><span class="eq"><span class="fx"><b>x</b><b>y</b></span></span>
        ${i === 6 ? '<svg class="sv"><path style="stroke:rgb(0, 0, 0);fill:none" d="M0 1"/></svg>' : ""}</div>
        ${i === 6 ? "" : i === 19 ? '<div class="optblock"><table><tr><td>A</td></tr></table></div>'
          : `<div class="opts inline">${choices}</div>`}
      </div>
      <div class="blk a"><span class="aval">${i === 0 ? "All options accepted" : i === 1 ? "0" : "(3)"}</span></div>
      <div class="blk e"><div class="ebody">private explanation</div></div>
    </div>`).join("");
  const d = draftFromHtml(html, { imageOrigins: [] });
  expect(hasErrors(d)).toBe(false);
  expect(canPublish(d)).toBe(true);
  expect(d.questions).toHaveLength(50);
  expect(d.questions.every((q) => q.options.length === 5)).toBe(true);
  expect(JSON.stringify(d.questions)).not.toContain("private explanation");
  expect(d.questions[6].html).toContain('stroke="rgb(0, 0, 0)"');
  expect(d.questions[19].html).toContain("<table>");
  expect(d.questions[2].html).toContain('class="fx"');
  expect(d.questions[2].options[0].html).not.toContain("(1)");
  expect(gradeAttempt(d.questions, { 1: "5", 2: "1", 7: "3", 20: "4" },
    { startedAt: 0, submittedAt: 1000, durationSec: 60 })).toMatchObject({ correct: 3, wrong: 1, unanswered: 46 });
});
