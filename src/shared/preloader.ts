/**
 * Video preloader decision (docs/12 §1.2) — shared by the inline <head> script and unit tests.
 *
 * `decidePreloader` is serialised with Function#toString into that script, so it must stay
 * self-contained: no imports, no references to module-level values, plain syntax only.
 */

export const PRELOADER_SESSION_KEY = "slb_pl";
/** Hard cap from navigation start: the fade starts by then (2.95 s leaves timer slack) and the
 *  overlay is gone ≤ 3.3 s. */
export const PRELOADER_CAP_MS = 2950;
/** Reduced motion: the logo poster instead of the video, for at most this long from when it shows (no fade). */
export const PRELOADER_POSTER_MS = 600;
export const PRELOADER_FADE_MS = 300;

export type PreloaderInput = {
  path: string;
  /** sessionStorage already has the flag (shown earlier in this browser session). */
  seen: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  /** navigator.connection.effectiveType ("" when unknown). */
  effectiveType: string;
};

export type PreloaderMode = "video" | "poster" | "none";

export function decidePreloader(input: PreloaderInput): PreloaderMode {
  if (input.seen) return "none";
  // Never on admin, APIs, the Library reader, checkout / payment pages, or the sign-in steps of
  // those flows (checkout redirects to /login when signed out).
  if (/^\/(admin|api)(\/|$)|^\/(ta|en|si)\/(library|checkout|payment|login|account)(\/|$)/.test(input.path)) return "none";
  if (input.saveData || input.effectiveType === "2g" || input.effectiveType === "slow-2g") return "none";
  if (input.reducedMotion) return "poster";
  return "video";
}

/** Hide if the video stalls mid-play for this long… */
export const PRELOADER_STALL_MS = 600;
/** …or has not started playing this long after the overlay appeared (slow network). */
export const PRELOADER_START_MS = 1200;

/**
 * Inline <head> script: the whole preloader, no React. Decides before first paint; when it runs
 * it sets html.pl-on (CSS cover + scroll lock) and, for the video, builds the overlay right away
 * as a child of <html> (outside <body>, so hydration never sees it) — the first video frame can
 * paint long before the app's JS loads. It owns every exit: video ended / error / stall > 600 ms,
 * tap or Skip, Esc, and the cap. Without JS nothing of it exists.
 */
export function preloaderInlineScript(skipLabel: string): string {
  // "<" -> \u003c keeps the label from ever closing the inline <script>.
  const label = JSON.stringify(skipLabel).replace(/</g, "\\u003c");
  return `(function(){try{
var decide=${decidePreloader.toString()};
var h=document.documentElement,c=navigator.connection||{},k=${JSON.stringify(PRELOADER_SESSION_KEY)};
var mode=decide({path:location.pathname,seen:sessionStorage.getItem(k)==="1",reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches,saveData:!!c.saveData,effectiveType:c.effectiveType||""});
if(mode==="none")return;
sessionStorage.setItem(k,"1");
h.classList.add("pl-on");h.setAttribute("data-pl",mode);
var done=false,box=null,stall=0,fade=mode==="poster"?0:${PRELOADER_FADE_MS};
function hide(){if(done)return;done=true;clearTimeout(stall);document.removeEventListener("pointerdown",hide,true);document.removeEventListener("keydown",esc,true);h.classList.add("pl-out");setTimeout(function(){h.classList.remove("pl-on","pl-out");h.removeAttribute("data-pl");if(box)box.remove();},fade);}
function esc(e){if(e.key==="Escape")hide();}
window.__slbPl={hide:hide,shownAt:performance.now()};
document.addEventListener("pointerdown",hide,true);document.addEventListener("keydown",esc,true);
if(mode==="video"){
box=document.createElement("div");box.className="preloader";box.setAttribute("aria-hidden","true");
// The frames are drawn into a <canvas> (never an LCP candidate); the <video> source is 1px, so the
// overlay does not become the page's Largest Contentful Paint — the page content stays LCP.
var cv=document.createElement("canvas");cv.className="preloader__video";cv.width=704;cv.height=396;var g=cv.getContext("2d");
var v=document.createElement("video");v.className="preloader__src";v.muted=true;v.defaultMuted=true;v.autoplay=true;v.playsInline=true;v.preload="auto";
v.setAttribute("muted","");v.setAttribute("playsinline","");
[["webm","video/webm"],["mp4","video/mp4"]].forEach(function(f){var s=document.createElement("source");s.src="/preloader/preloader."+f[0];s.type=f[1];v.appendChild(s);});
var rvfc=typeof v.requestVideoFrameCallback==="function";
function draw(){if(done)return;if(v.readyState>=2)g.drawImage(v,0,0,704,396);if(rvfc)v.requestVideoFrameCallback(draw);else requestAnimationFrame(draw);}
function watch(ms){clearTimeout(stall);stall=setTimeout(hide,typeof ms==="number"?ms:${PRELOADER_STALL_MS});}
function ok(){clearTimeout(stall);}
v.addEventListener("ended",function(){if(v.readyState>=2)g.drawImage(v,0,0,704,396);hide();});v.addEventListener("error",hide,true);v.addEventListener("stalled",watch);v.addEventListener("waiting",watch);v.addEventListener("playing",ok);v.addEventListener("timeupdate",ok);
var b=document.createElement("button");b.type="button";b.tabIndex=-1;b.className="preloader__skip";b.textContent=${label};
box.appendChild(cv);box.appendChild(v);box.appendChild(b);h.appendChild(box);watch(${PRELOADER_START_MS});draw();
}
// Video: cap from navigation start. Poster: shown from now, no fade (reduced motion).
setTimeout(hide,mode==="poster"?${PRELOADER_POSTER_MS}:Math.max(0,${PRELOADER_CAP_MS}-performance.now()));
}catch(e){}})();`;
}
