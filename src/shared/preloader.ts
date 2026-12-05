import { PRELOADER_BG, PRELOADER_LIFT } from "@/config/preloader";

/**
 * Video preloader decision (docs/12 §1.2, docs/13 A2) — shared by the inline <head> script and unit tests.
 *
 * `decidePreloader` is serialised with Function#toString into that script, so it must stay
 * self-contained: no imports, no references to module-level values, plain syntax only.
 */

/** localStorage flag (sessionStorage if localStorage throws): set once the preloader has shown,
 *  so it plays on the first-ever visit of this browser only. */
export const PRELOADER_SEEN_KEY = "slb_pl_seen";
/** Video: the fade starts at the video's end or this long after its first `playing` event, whichever
 *  comes first (docs/14 R0.1) — the timer runs from when the video actually plays, not from page load,
 *  so a slow start never cuts the intro short. The ×3 video is ≈ 3.2 s. */
export const PRELOADER_PLAY_MS = 3400;
/** Absolute cap from navigation start: the overlay is gone by then whatever happens (the fade
 *  starts PRELOADER_FADE_MS earlier). */
export const PRELOADER_CAP_MS = 5000;
/** Reduced motion: the logo poster instead of the video, for at most this long from when it shows (no fade). */
export const PRELOADER_POSTER_MS = 600;
export const PRELOADER_FADE_MS = 300;

export type PreloaderInput = {
  path: string;
  /** Storage already has the flag (shown before in this browser), or no storage is usable. */
  seen: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  /** navigator.connection.effectiveType ("" when unknown). */
  effectiveType: string;
};

export type PreloaderMode = "video" | "poster" | "none";

export function decidePreloader(input: PreloaderInput): PreloaderMode {
  if (input.seen) return "none";
  // Home entry pages only ("/", "/ta", "/en", "/si" exactly): a visitor landing on any inner page
  // (from Google, a shared link, checkout…) never sees it.
  if (!/^\/((ta|en|si)\/?)?$/.test(input.path)) return "none";
  if (input.saveData || input.effectiveType === "2g" || input.effectiveType === "slow-2g") return "none";
  if (input.reducedMotion) return "poster";
  return "video";
}

/** Hide if the video stalls mid-play for this long. */
export const PRELOADER_STALL_MS = 600;
/** Not playing this long after the overlay appeared (slow network) → the logo poster for
 *  PRELOADER_POSTER_MS instead, then hide. */
export const PRELOADER_START_MS = 1200;

/**
 * Inline <head> script: the whole preloader, no React. Decides before first paint; when it runs
 * it sets html.pl-on (CSS cover + scroll lock) and, for the video, builds the overlay right away
 * as a child of <html> (outside <body>, so hydration never sees it) — the first video frame can
 * paint long before the app's JS loads. It owns every exit: video ended, first `playing` + 3.4 s,
 * not playing within 1.2 s (→ poster 600 ms), error / stall > 600 ms, tap or Skip, Esc, and the
 * 5 s cap. Without JS nothing of it exists.
 */
export function preloaderInlineScript(skipLabel: string): string {
  // "<" -> \u003c keeps the label from ever closing the inline <script>.
  const label = JSON.stringify(skipLabel).replace(/</g, "\\u003c");
  return `(function(){try{
var decide=${decidePreloader.toString()};
var h=document.documentElement,c=navigator.connection||{},k=${JSON.stringify(PRELOADER_SEEN_KEY)},st=null;
try{localStorage.getItem(k);st=localStorage;}catch(e){try{sessionStorage.getItem(k);st=sessionStorage;}catch(e2){}}
var mode=decide({path:location.pathname,seen:!st||st.getItem(k)==="1",reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches,saveData:!!c.saveData,effectiveType:c.effectiveType||""});
if(mode==="none")return;
st.setItem(k,"1");
h.style.setProperty("--preloader-bg",${JSON.stringify(PRELOADER_BG)});h.style.setProperty("--preloader-lift",${JSON.stringify(String(PRELOADER_LIFT))});
h.classList.add("pl-on");h.setAttribute("data-pl",mode);
var done=false,box=null,v=null,stall=0,start=0,played=false,fade=mode==="poster"?0:${PRELOADER_FADE_MS};
function hide(){if(done)return;done=true;clearTimeout(stall);clearTimeout(start);document.removeEventListener("pointerdown",hide,true);document.removeEventListener("keydown",esc,true);h.classList.add("pl-out");setTimeout(function(){h.classList.remove("pl-on","pl-out");h.removeAttribute("data-pl");h.style.removeProperty("--preloader-bg");h.style.removeProperty("--preloader-lift");if(!h.getAttribute("style"))h.removeAttribute("style");if(box)box.remove();},fade);}
function esc(e){if(e.key==="Escape")hide();}
window.__slbPl={hide:hide,shownAt:performance.now()};
document.addEventListener("pointerdown",hide,true);document.addEventListener("keydown",esc,true);
if(mode==="video"){
box=document.createElement("div");box.className="preloader";box.setAttribute("aria-hidden","true");
// The frames are drawn into a <canvas> (never an LCP candidate); the <video> source is 1px, so the
// overlay does not become the page's Largest Contentful Paint — the page content stays LCP.
// Each frame is drawn 2px larger than the canvas (1px off every edge) so compression fringes at the
// frame border are cropped; the overlay is the video's own sampled colour, and the CSS lift +
// multiply (globals.css) keys the mottled paper to exactly that colour, so there is no box.
var cv=document.createElement("canvas");cv.className="preloader__video";cv.width=704;cv.height=396;var g=cv.getContext("2d");
v=document.createElement("video");v.className="preloader__src";v.muted=true;v.defaultMuted=true;v.autoplay=true;v.playsInline=true;v.preload="auto";
v.setAttribute("muted","");v.setAttribute("playsinline","");
[["webm","video/webm"],["mp4","video/mp4"]].forEach(function(f){var s=document.createElement("source");s.src="/preloader/preloader."+f[0];s.type=f[1];v.appendChild(s);});
var rvfc=typeof v.requestVideoFrameCallback==="function";
function draw(){if(done||!box)return;if(v.readyState>=2)g.drawImage(v,-1,-1,706,398);if(rvfc)v.requestVideoFrameCallback(draw);else requestAnimationFrame(draw);}
function watch(){if(!played)return;clearTimeout(stall);stall=setTimeout(hide,${PRELOADER_STALL_MS});}
function ok(){clearTimeout(stall);}
// Slow start: swap the video for the logo poster (same CSS as reduced motion), shown briefly, no fade.
function poster(){if(done||played)return;h.setAttribute("data-pl","poster");v.pause();v.removeAttribute("src");box.remove();box=null;fade=0;window.__slbPl.posterAt=performance.now();setTimeout(hide,${PRELOADER_POSTER_MS});}
v.addEventListener("playing",function(){ok();if(played||done||!box)return;played=true;clearTimeout(start);window.__slbPl.playingAt=performance.now();setTimeout(hide,${PRELOADER_PLAY_MS});});
v.addEventListener("ended",function(){if(v.readyState>=2)g.drawImage(v,-1,-1,706,398);hide();});v.addEventListener("error",function(){if(box)hide();},true);v.addEventListener("stalled",watch);v.addEventListener("waiting",watch);v.addEventListener("timeupdate",ok);
var b=document.createElement("button");b.type="button";b.tabIndex=-1;b.className="preloader__skip";b.textContent=${label};
box.appendChild(cv);box.appendChild(v);box.appendChild(b);h.appendChild(box);start=setTimeout(poster,${PRELOADER_START_MS});draw();
// Absolute cap from navigation start: the fade ends by ${PRELOADER_CAP_MS} ms.
setTimeout(hide,Math.max(0,${PRELOADER_CAP_MS - PRELOADER_FADE_MS}-performance.now()));
}else{
// Reduced motion: the poster, shown from now, no fade.
setTimeout(hide,${PRELOADER_POSTER_MS});
}
}catch(e){}})();`;
}
