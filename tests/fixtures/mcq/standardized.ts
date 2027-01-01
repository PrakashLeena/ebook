/** The two exported question layouts, repeated to exercise a full paper. */
const choices = ["பிளாங் மாறிலி", "பரப்பிழுவை", "சக்தி", "தொடர்பு வேகம்", "ஒலிச் செறிவு மட்டம்"];
const graphs = choices.map((_, i) =>
  `<svg class="sv" viewBox="0 0 50 50"><path d="M0 40 L40 ${i * 8}" stroke="black"/></svg>(${i + 1})`).join("");

export const standardizedPaper = '<header class="doc-head"><h1>Physics 2024 MCQ</h1></header>' +
  Array.from({ length: 50 }, (_, i) => {
    const n = i + 1;
    const visual = n === 7;
    const options = choices.map((text, j) =>
      `<div class="opt"><span class="on">(${j + 1})</span><div>${visual ? "" : text}</div></div>`).join("");
    return `<section class="item" id="q${n}">
      <div class="blk q">
        <div class="lbl">Question ${n}</div>
        <div class="stem">${visual ? graphs : "அலகு இருக்கின்றபோதிலும் பரிமாணம் இல்லாத பௌதிகக் கணியம் பின்வருவனவற்றில் யாது?"}</div>
        <div class="opts inline">${options}</div>
      </div>
      <div class="blk a"><span class="lbl">Answer</span><span class="aval">${visual ? "(3)" : "(5) &nbsp;ஒலிச் செறிவு மட்டம்"}</span></div>
      <div class="blk e"><div class="lbl">Elaboration</div><div class="ebody">private solution</div></div>
    </section>`;
  }).join("");
