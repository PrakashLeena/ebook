# MCQ Practice guide (for the owner)

MCQ Practice lets a student sit a past-paper multiple-choice test on the website: a timer, 50 questions, an instant mark and the explanations. This guide explains what students see, how you add a set, how you manage sets, and what to do when an upload is refused.

---

## 1. What students see

**The hub: `/[lang]/practice`** (for example `/ta/practice`).
All published sets in that medium, grouped by level (A/L, O/L), then subject, then year. If no set is published yet, the page says so instead of showing a blank screen. The same hub is reached from the **MCQ Practice** quick button on the home page.

**A set page: `/[lang]/practice/<set-name>`.**
It shows the paper's title, the number of questions, the time allowed and a **Start** button. Nothing about the answers is on this page.

**Start.**
Pressing Start asks the server to begin the test. The server notes the start time and hands the browser a signed ticket. The default time is **2 hours**. The clock on screen counts down from the *server's* start time, so:
- refreshing the page does not restart the clock;
- a phone that goes to sleep does not gain extra time;
- changing the device clock does not help.

**Answering.**
One question at a time (Next / Previous), with the clock fixed at the top. Tapping an option selects it; tapping again changes it. A question can be left blank.

**Submit.**
The student presses Submit and confirms. When the time runs out the test is **submitted automatically** with whatever has been answered. The server marks it; the browser never holds the answers while the test is running.

**Result and explanations.**
Score (for example 34/50), percentage, how many were right, wrong and blank, the time used, and a review of every question showing the student's choice, the right answer and your explanation. A submission that arrives more than 90 seconds after the time limit is marked "overtime".

**What is stored.**
Only students who are **signed in** get their attempt saved (score, answers, time used) so it appears in their account. Someone who is not signed in can still take the test and see the full result, but nothing is saved, and the page offers a "sign in to save" link. Submitting the same attempt twice stores it once.

**Sign-in rules.**
Practice never requires sign-in. Signing in only adds saving.

---

## 2. Admin: adding a set

**Admin → MCQ Practice → Upload a set.**

1. **Past paper.** Choose the A/L or O/L paper this set belongs to (type in the filter box, for example `2021 physics ta`). The set takes its subject, year and medium from the paper. If the paper already has a set, saving **replaces its questions** and keeps the same web address.
2. **File.** Choose one of the three accepted file types below.
3. **Time (minutes).** 5 to 240. The default is 120.
4. **Check file** (a dry run, nothing is saved). You see a table of every question with its pictures, diagrams, the five options, the right answer marked with a tick and the explanation, plus a list of errors (red) and warnings (amber).
5. **Save draft** or **Publish.** A draft is invisible to students. Publish needs every question to have an answer.

### The three accepted file types

**(1) Standardized static HTML.** The finished, uniform HTML where every question is an `<article class="q">` block:

```html
<article class="q" id="q1">
  <span class="qno">1</span>
  <div class="stem"><p>Question text</p></div>
  <ol class="opts o-5">
    <li><span class="on">(1)</span><span class="ot">First option</span></li>
    <li class="ok"><span class="on">(2)</span><span class="ot">Right option</span></li>
  </ol>
  <div class="answer"><span class="badge">(2)</span></div>
  <section class="ex"><p>Explanation</p></section>
</article>
```

**(2) Interactive MCQ HTML.** The animated file in which all questions sit in one script as `const Q=[ … ]`:

```html
<script>
const Q=[
 { t:'Question text', d:'<svg>…</svg>', o:['opt 1','opt 2','opt 3','opt 4','opt 5'], a:1, e:'Explanation', w:w1 },
 …
];
</script>
```
`t` is the question, `d` an optional diagram, `o` the options, `a` the right option counted from 0 (so `a:1` means option 2), `e` the explanation and `w` the animation (not used in Practice).
Because the diagrams and options can be produced by the file's own code, this file is **read inside your own browser, in a locked box** (a hidden sandbox with no internet access and no access to the website). The website's server never runs the file's code. After reading, the browser sends only plain text and pictures, and the server checks and cleans them exactly as for any other upload. Pictures are renamed `img-1.png`, `img-2.png`, … and stored separately. The animations are dropped (the preview tells you how many).
You will see: *"Interactive MCQ HTML detected: questions are extracted in a sandbox."* followed by the number of questions and pictures found.

**(3) JSON.** The plain data format:

```json
{
  "title": { "en": "2021 A/L Physics I" },
  "durationSec": 7200,
  "questions": [
    { "n": 1, "text": "<p>2 + 2 = ?</p>",
      "options": [ { "key": "1", "text": "3" }, { "key": "2", "text": "4" } ],
      "answer": "2", "explanation": "<p>Four.</p>", "image": "q1.png" }
  ]
}
```
Pictures named in `"image"` are chosen in a second file box on the form. In `text`, `options` and `explanation` you may also write `<img src="q1.png">` and the matching picture is used.

### Linking to its past paper
The "Past paper" box in step 1 is the link. Students then see a **Practice this paper** button on that paper's page.

---

## 3. Managing sets

**Admin → MCQ Practice** lists every set with its status, number of questions, time and number of attempts.

- **Publish / Unpublish.** Unpublishing hides the set from students at once; attempts already saved are kept.
- **Replace a set.** Upload again against the same past paper. The questions and pictures are replaced; the address stays the same; saved attempts stay.
- **Delete.** Removes the set, its pictures **and every saved attempt of that set**. This cannot be undone.
- **Where images are stored.** In the public storage bucket under `mcq/<set id>/`, with file names made from the picture's content, served through the CDN. Replacing a set removes pictures it no longer uses.

---

## 4. Troubleshooting: messages the upload can show

| Message | What it means | What to do |
|---|---|---|
| *File too large (max 3 MB)* | The file is over 3 MB. | Shrink or split the pictures inside it. |
| *This HTML was not recognised (no `<article class="q">` blocks found). Accepted files: …* | The file is none of the three accepted types. | Use a standardized HTML, an Interactive MCQ HTML (`const Q=[…]`) or JSON file. |
| *This is an Interactive MCQ HTML file … choose it in the upload form* | An Interactive file reached the server as plain HTML (for example from a script). | Use the upload form; it reads the file in the sandbox first. |
| *The file's script failed: …* | The Interactive file's own code crashed while loading, so the questions could not be read. | Open the file in a browser and check it works; fix the script error shown. |
| *Q is not an array* (inside the line above) | The file has no `const Q=[…]` list. | Check the file is the right one. |
| *The file did not finish loading within 5 seconds* | The Interactive file's code is too slow or loops forever. | Remove heavy start-up code. |
| *The converted file is N MB; the upload limit is about 4.4 MB* | After reading, the questions and pictures together are too big for one upload. | Compress or remove large pictures. |
| *N images found; at most 60 are allowed* | More than 60 pictures. | Reduce the pictures. |
| *img-N.png is too large (max ~1 MB per image)* / *image too large (max ~1 MB)* | One picture is over about 1 MB. | Compress it. |
| *images must be PNG, JPEG, GIF or WebP* | A picture is in another format. | Convert it. |
| *Not valid JSON: …* (with a line number) | A comma, bracket or quote is missing. | Go to the line shown. |
| *questions.N.answer: …*, *option key must be 1–9 or a–h*, *at least 2 options*, *question text is empty* | The JSON has a wrong or missing value; the path says where. | Correct that field. A misspelt field name is reported as "Unrecognized key". |
| *QN has no answer* (amber) | The question has no right answer. | You can save a draft but not publish. Add the answer. |
| *QN: answer (X) is not one of its options* | The answer key does not match an option. | Fix the key. |
| *QN appears twice* | Two questions share a number. | Renumber. |
| *Numbering jumps from QN to QM* (amber) | A question number is missing. | Usually a missing question; check. |
| *QN has fewer than 2 options* / *has duplicate option keys* | Options are missing or repeated. | Fix the options. |
| *QN has no question text* | An empty question. | Add the text. |
| *QN option (k) is empty* (amber) | An option has no content. | Check it is not a failed picture. |
| *QN has no explanation* (amber) | No explanation written. | Optional, but students see it after submitting. |
| *QN: image "name" was not uploaded* (amber) | The JSON names a picture that was not chosen. | Choose it in the pictures box. |
| *QN text: N image(s) removed (only uploaded images are allowed)* (amber) | A picture pointed to another website and was removed for safety. | Upload it as a file instead. |
| *Fix the errors first: …* | Saving was refused because the check found an error. | Fix the red items, check again. |
| *Every question needs an answer before publishing (save as draft instead)* | Publish needs a complete answer key. | Add the missing answers. |
| *Pick an A/L or O/L past paper that is not archived* | The chosen paper is archived or not A/L–O/L. | Choose another paper. |
| *Request too large* | The upload as a whole is over the server's limit (about 4.5 MB). | Reduce pictures. |
| *NEXT_PUBLIC_R2_PUBLIC_BASE_URL is not set — cannot store question images* | A server setting is missing. | Tell the developer. |

Diagrams are cleaned for safety: scripts, animations, `<style>` blocks and links are removed. Shapes, lines and text in SVG are kept, so a plain diagram looks the same; an animated one becomes still.

---

## 5. Limits

| Item | Limit |
|---|---|
| File size | 3 MB per file |
| One upload (file + pictures together) | about 4.4 MB |
| Pictures per set | 60 |
| Size of one picture | about 1 MB (PNG, JPEG, GIF or WebP) |
| Questions per set | 200 |
| Options per question | 2 to 9 |
| Time allowed | 5 minutes to 4 hours (default 2 hours) |
| One question's text / one option / one explanation | 30,000 / 20,000 / 60,000 characters |

---

## 6. Before publishing

**Check every answer against the official marking scheme.** The uploaded file's answers are used exactly as they are; the website cannot know if the file has a mistake. The preview for an Interactive file reminds you: *"Check answers against the marking scheme before publishing."* The 2021 A/L Physics set still needs this check before it goes live.

Suggested routine: Check file → read the preview with the marking scheme open → Save draft → open the set once as a student → Publish.
