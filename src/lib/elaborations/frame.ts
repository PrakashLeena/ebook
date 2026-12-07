/**
 * The protected elaboration frame (docs/13 C3, docs/15 P1.4). Pure helpers (unit-tested): which
 * page to serve, the injected watermark / copy-blocking / position script, and the headers.
 *
 * The frame is served from our origin but the viewer embeds it with sandbox="allow-scripts" (no
 * allow-same-origin) and the response carries `Content-Security-Policy: sandbox allow-scripts`, so
 * its scripts run in an opaque origin: they can never read our cookies or call our APIs. Saving
 * the page is still possible for a determined user — the watermark names them (deterrence, not DRM).
 */
import { AUDIO_PLACEHOLDER } from "./html";

export const FRAME_VIEWS = ["auto", "pc", "mobile"] as const;
export type FrameView = (typeof FRAME_VIEWS)[number];

/** Phones / small tablets (the viewer asks for `mobile` below 768px; `auto` guesses from the UA). */
const MOBILE_UA = /Android|iPhone|iPod|Mobile|Opera Mini|IEMobile/i;

/** Serve mobile.html only when one exists and the viewer wants a phone layout. */
export function pickView(view: FrameView, hasMobile: boolean, userAgent: string | null): "pc" | "mobile" {
  if (!hasMobile) return "pc";
  if (view === "auto") return MOBILE_UA.test(userAgent ?? "") ? "mobile" : "pc";
  return view;
}

/** Presigned audio must outlive the listening session: duration + 20 min (1 h + 20 min if unknown), ≤ 7 days. */
export const audioTtlSec = (durationSec?: number | null) => Math.min(7 * 24 * 3600, (durationSec && durationSec > 0 ? durationSec : 3600) + 20 * 60);

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** JSON safe inside <script> (no </script>, no U+2028/9 surprises). */
const scriptJson = (v: unknown) =>
  JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export type FrameWatermark = { name: string; email: string; date: string };

/** Tiled diagonal "name · email · date" as an SVG data URI (CSS background; img-src data: is allowed). */
export function watermarkDataUri(w: FrameWatermark): string {
  const text = escapeXml([w.name, w.email, w.date].filter(Boolean).join(" · ").slice(0, 120));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><text x="210" y="110" text-anchor="middle" transform="rotate(-24 210 110)" font-family="sans-serif" font-size="15" fill="rgba(90,90,90,0.16)">${text}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** The script added to every frame: watermark (re-applied if removed), copy / print blocking, video position. */
function frameScript(opts: { watermark: string; startSec: number }): string {
  const cfg = scriptJson({ wm: opts.watermark, start: opts.startSec });
  return `<style id="__slb_css">@media print{html,body{display:none!important}}html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>
<script>(function(){var C=${cfg};
var S="position:fixed;inset:0;pointer-events:none;z-index:2147483647;background-repeat:repeat;opacity:1;display:block;visibility:visible;background-image:url(\\""+C.wm+"\\")",O=new MutationObserver(function(){wm();});
function wm(){var e=document.getElementById("__slb_wm"),p=document.body||document.documentElement;if(!e||e.parentNode!==p){if(e&&e.parentNode)e.parentNode.removeChild(e);e=document.createElement("div");e.id="__slb_wm";e.setAttribute("aria-hidden","true");p.appendChild(e);O.disconnect();O.observe(p,{childList:true});O.observe(e,{attributes:true});}
if(e.getAttribute("style")!==S)e.setAttribute("style",S);}
if(document.body)wm();else document.addEventListener("DOMContentLoaded",wm);setInterval(wm,2000);
["contextmenu","copy","cut","dragstart","selectstart"].forEach(function(t){document.addEventListener(t,function(e){e.preventDefault();},true);});
document.addEventListener("keydown",function(e){var k=(e.key||"").toLowerCase();if((e.ctrlKey||e.metaKey)&&"spcua".indexOf(k)>=0){e.preventDefault();}},true);
function hook(a){if(a.__slb)return;a.__slb=1;if(C.start>0){var s=function(){try{if(a.duration&&C.start<a.duration-5)a.currentTime=C.start;}catch(_){}};if(a.readyState>0)s();else a.addEventListener("loadedmetadata",s,{once:true});}
var last=0;a.addEventListener("timeupdate",function(){var n=Date.now();if(n-last<5000)return;last=n;try{parent.postMessage({type:"elab:position",sec:Math.floor(a.currentTime)},"*");}catch(_){}});}
function scan(){var l=document.getElementsByTagName("audio");for(var i=0;i<l.length;i++)hook(l[i]);}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",scan);else scan();setInterval(scan,3000);
})();</script>`;
}

/**
 * docs/16 F1 — audio guard. Pages like the chalkboard animation route the <audio> element through
 * Web Audio (`createMediaElementSource` → analyser) to drive a "talking" mouth. Our frame runs in an
 * opaque origin and the audio is a presigned R2 URL on another origin without CORS, so the browser
 * treats it as tainted and the Web Audio graph outputs silence. Making createMediaElementSource
 * throw sends those pages down their own fallback (simulated levels) while the element plays
 * normally to the speakers. Must run before any page script → first element in <head>.
 */
export const AUDIO_GUARD =
  '<script>(function(){try{var A=window.AudioContext||window.webkitAudioContext;if(A&&A.prototype){A.prototype.createMediaElementSource=function(){throw new Error("disabled")};}}catch(e){}})();</script>';

/** Put the audio guard first inside <head> (creating one after <html> / at the very start if missing). */
export function injectAudioGuard(html: string): string {
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + AUDIO_GUARD + html.slice(head.index + head[0].length);
  const root = /<html\b[^>]*>/i.exec(html);
  if (root) return html.slice(0, root.index + root[0].length) + `<head>${AUDIO_GUARD}</head>` + html.slice(root.index + root[0].length);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return html.slice(0, at) + AUDIO_GUARD + html.slice(at);
}

/**
 * Drop `crossorigin` from <audio> / <source> tags: it would make the browser require CORS from R2
 * (which we don't loosen) and the request would fail. Also applied at finalize; repeated here for
 * files stored before docs/16.
 */
export function stripAudioCrossorigin(html: string): string {
  return html.replace(/<(?:audio|source)\b[^>]*>/gi, (tag) => tag.replace(/\s+crossorigin(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=[\s/>])/gi, ""));
}

/** Swap {{AUDIO_URL}} for the presigned URL, add the audio guard first in <head> and the protection script before </body>. */
/**
 * docs/17: chalkboard template controls on phones. Its fixed control bar (~795px) overflows a
 * phone screen to the left and ▶ Start is tiny inside the scaled stage. On small screens this wraps
 * the bar inside the viewport (seek on top, 44px buttons), adds a large fixed Start button that
 * clicks the original, and lets any touch wake the auto-hidden controls. Serve-time only — the
 * uploaded file is unchanged.
 */
export const MOBILE_CONTROLS_PATCH = `<style id="__slb_mobile">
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
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();})();</script>`;

/** The chalkboard template is recognised by its control bar / start overlay ids. */
export const isChalkboard = (html: string) => html.includes('id="controls"') || html.includes('id="startOverlay"');

/** docs/17: insert MOBILE_CONTROLS_PATCH before </body> on chalkboard pages, once only. */
export function injectMobileControls(html: string): string {
  if (!isChalkboard(html) || html.includes('id="__slb_mobile"')) return html;
  const at = html.search(/<\/body\s*>/i);
  return at >= 0 ? html.slice(0, at) + MOBILE_CONTROLS_PATCH + html.slice(at) : html + MOBILE_CONTROLS_PATCH;
}

export function buildFrameHtml(html: string, opts: { audioUrl?: string; watermark: FrameWatermark; startSec?: number }): string {
  const withAudio = injectMobileControls(injectAudioGuard(stripAudioCrossorigin(html.split(AUDIO_PLACEHOLDER).join(opts.audioUrl ? escapeAttr(opts.audioUrl) : ""))));
  const script = frameScript({ watermark: watermarkDataUri(opts.watermark), startSec: Math.max(0, Math.floor(opts.startSec ?? 0)) });
  const at = withAudio.search(/<\/body\s*>/i);
  return at >= 0 ? `${withAudio.slice(0, at)}${script}${withAudio.slice(at)}` : `${withAudio}${script}`;
}

/** CSP of the frame response: sandboxed (opaque origin), inline code only, Google Fonts, audio from R2. */
export function frameCsp(mediaOrigin?: string): string {
  return [
    "sandbox allow-scripts",
    "default-src 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com data:",
    "img-src data: blob:",
    `media-src ${mediaOrigin ?? "'none'"}`,
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join("; ");
}

export function frameHeaders(mediaOrigin?: string): Record<string, string> {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": frameCsp(mediaOrigin),
    "X-Frame-Options": "SAMEORIGIN",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  };
}

/** Watermark date in Asia/Colombo (dates in UTC in DB; display in Colombo). */
export const colomboDate = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", day: "2-digit", month: "short", year: "numeric" });

// ── Error page (docs/16 F2): never raw JSON inside the frame ──────────────────────────────────

export type FrameErrorReason = "no_session" | "device_limit" | "not_owned" | "not_found" | "rate_limited" | "forbidden";

export const FRAME_ERROR_STATUS: Record<FrameErrorReason, number> = {
  no_session: 401,
  device_limit: 401,
  not_owned: 403,
  forbidden: 403,
  not_found: 404,
  rate_limited: 429,
};

export type FrameErrorText = { message: string; action?: string };

/**
 * A small styled page for 401 / 403 / 404 / 429. The action link opens in the top window
 * (`target="_top"`, a user click — the viewer's sandbox and this page's CSP both allow
 * `allow-top-navigation-by-user-activation`); "Try again" reloads the frame itself. No script.
 */
export function frameErrorHtml(opts: { lang: string; reason: FrameErrorReason; text: FrameErrorText; href?: string; top?: boolean }): string {
  const { lang, reason, text, href, top = true } = opts;
  const link =
    text.action && href
      ? `<a class="btn" href="${escapeAttr(href)}"${top ? ' target="_top"' : ""}>${escapeXml(text.action)}</a>`
      : "";
  return `<!DOCTYPE html><html lang="${escapeAttr(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#f7f5ef;color:#1d2433;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Tamil","Noto Sans Sinhala",sans-serif}
.box{max-width:420px;margin:16px;padding:24px;border:1px solid #e3dfd3;border-radius:16px;background:#fff;text-align:center}
.box p{margin:0 0 16px}.btn{display:inline-block;min-height:44px;line-height:44px;padding:0 20px;border-radius:999px;background:#13294b;color:#fff;font-weight:700;text-decoration:none}
.btn:focus-visible{outline:3px solid #d4a017;outline-offset:2px}</style></head>
<body><div class="box" data-reason="${reason}" role="alert"><p>${escapeXml(text.message)}</p>${link}</div></body></html>`;
}

/** CSP of the error page: no scripts at all; top navigation only from a user click. */
export function frameErrorCsp(): string {
  return ["sandbox allow-top-navigation-by-user-activation", "default-src 'none'", "style-src 'unsafe-inline'", "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'"].join("; ");
}

export function frameErrorHeaders(): Record<string, string> {
  return { ...frameHeaders(), "Content-Security-Policy": frameErrorCsp() };
}
