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

/**
 * Inline <head> script. Decides before first paint, then owns the timing so the overlay can never
 * outlive the cap even if React is slow: sets html.pl-on (CSS paper cover + scroll lock) and
 * data-pl, marks the session, hides on tap / Esc / cap. window.__slbPl.hide() is shared with the
 * React overlay (video ended / error / stall).
 */
export function preloaderInlineScript(): string {
  return `(function(){try{
var decide=${decidePreloader.toString()};
var h=document.documentElement,c=navigator.connection||{},k=${JSON.stringify(PRELOADER_SESSION_KEY)};
var mode=decide({path:location.pathname,seen:sessionStorage.getItem(k)==="1",reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches,saveData:!!c.saveData,effectiveType:c.effectiveType||""});
if(mode==="none")return;
sessionStorage.setItem(k,"1");
h.classList.add("pl-on");h.setAttribute("data-pl",mode);
var done=false;
var fade=mode==="poster"?0:${PRELOADER_FADE_MS};
function hide(){if(done)return;done=true;document.removeEventListener("pointerdown",hide,true);document.removeEventListener("keydown",esc,true);h.classList.add("pl-out");setTimeout(function(){h.classList.remove("pl-on","pl-out");h.removeAttribute("data-pl");window.dispatchEvent(new Event("slb-pl-done"));},fade);}
function esc(e){if(e.key==="Escape")hide();}
window.__slbPl={hide:hide,shownAt:performance.now()};
document.addEventListener("pointerdown",hide,true);document.addEventListener("keydown",esc,true);
// Video: cap from navigation start. Poster: shown from now, no fade (reduced motion).
setTimeout(hide,mode==="poster"?${PRELOADER_POSTER_MS}:Math.max(0,${PRELOADER_CAP_MS}-performance.now()));
}catch(e){}})();`;
}
