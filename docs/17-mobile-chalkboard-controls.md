# 17 — Chalkboard video controls don't work on phones (diagnosed + fix verified)

## Diagnosis (reproduced with the real 2021 file in our sandboxed frame, Playwright Pixel 5 / iPhone 13)
- The chalkboard HTML's control bar `#controls` is `position:fixed; right:18px` with fixed-width children (timer 150px, seek 220px, hint 160px, 5 buttons) → **~795px wide**. On a 393px phone it overflows to the **left, off-screen**: `#btnPlay` sat at x = −315px. So Play/Pause, Audio, Restart, 16:9 and the seek bar were simply not on screen.
- `▶ Start` (`#bigStart`) lives inside the scaled stage (scale 0.24 on phones) → about **50×20 px**, hard to hit.
- Controls auto-hide after 2.2 s and only wake on `mousemove`/keys.

## Fix (serve-time, no change to uploaded files) — verified
Add a **mobile controls patch** in `src/lib/elaborations/frame.ts`, injected by `buildFrameHtml` before `</body>` **only when the HTML contains `id="controls"` or `id="startOverlay"`** (chalkboard template). Exact snippet that passed the tests:

```html
<style id="__slb_mobile">
@media (max-width: 820px), (max-height: 500px) {
  #controls{left:6px!important;right:6px!important;bottom:6px!important;max-width:calc(100vw - 12px);flex-wrap:wrap;justify-content:center;gap:6px!important;padding:6px!important;box-sizing:border-box}
  #controls #seek{order:-1;flex:1 1 100%;width:auto!important;min-width:0;height:28px}
  #controls #timer{min-width:0!important;font-size:13px!important}
  #controls #hint{display:none!important}
  #controls button{padding:8px 10px!important;font-size:13px!important;min-height:44px;min-width:44px}
  #startOverlay button{visibility:hidden}
  #__slb_start{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483646;font:700 20px system-ui,sans-serif;padding:16px 34px;min-height:56px;border:0;border-radius:14px;background:#ffe27a;color:#14251d;box-shadow:0 8px 30px rgba(0,0,0,.45);cursor:pointer}
}
@media (min-width: 821px) and (min-height: 501px){#__slb_start{display:none}}
</style>
<script>(function(){function init(){var o=document.getElementById("startOverlay"),b=document.getElementById("bigStart");if(!o||!b||document.getElementById("__slb_start"))return;
var m=document.createElement("button");m.id="__slb_start";m.type="button";m.textContent=b.textContent||"▶ Start";m.addEventListener("click",function(){b.click();});document.body.appendChild(m);
function sync(){m.style.display=getComputedStyle(o).display==="none"?"none":"";}new MutationObserver(sync).observe(o,{attributes:true,attributeFilter:["style","class"]});sync();
document.addEventListener("touchstart",function(){try{window.dispatchEvent(new MouseEvent("mousemove"));}catch(e){}},{passive:true,capture:true});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();})();</script>
```
What it does: on phones/small landscape the bar wraps inside the screen (seek full width on top, 44px buttons, hint hidden); a large fixed **▶ Start** button replaces the tiny scaled one (it clicks the original, hides when the overlay hides); any touch wakes the auto-hidden controls.

Results after the patch (Pixel 5 portrait, iPhone 13 portrait, Pixel 5 landscape): Start works; `#btnPlay`, `#btnAudio`, `#btnStart`, `#btnLayout`, `#seek` all inside the viewport; Play/Pause toggles, including after the controls auto-hid.

## Also
- Viewer on phones: let the frame fill the screen height (`height: calc(100dvh - <top bar>)`) instead of `min-h-[60dvh]`, so the 9:16 stage isn't letter-boxed into a short box.
- Template fix for future files: the same responsive rules should go into the chalkboard generator/template (skill), so standalone files work on phones too. The serve-time patch stays as a safety net.

## Tests
Unit: patch injected only when `id="controls"`/`id="startOverlay"` present; once only. Playwright (fixture copy of the 2021 file served with the frame CSP, Pixel 5 + iPhone 13 + landscape): all control buttons within viewport, Start hides overlay, Play toggles twice, works after auto-hide.

## Prompt
```
Read docs/17-mobile-chalkboard-controls.md. Implement the serve-time mobile controls patch exactly as given (conditional injection in buildFrameHtml), the viewer height change, and the tests. Gate + layout matrix, commit, push. Then tell me to re-test on my phone.
```
