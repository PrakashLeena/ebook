/**
 * Browser-only half of the Interactive MCQ import (docs/20 U4). Runs the uploaded file's own
 * JavaScript inside a hidden iframe with `sandbox="allow-scripts"` (no allow-same-origin → opaque
 * origin: no cookies, no storage, no access to this page) and a CSP that blocks all network.
 * The only way out is `postMessage` of plain JSON, accepted only from that iframe's window.
 */
import { acceptSandboxMessage, type SandboxMessage } from "./interactive";

export const SANDBOX_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";
export const SANDBOX_TIMEOUT_MS = 5000;

/** Runs after the file's own scripts (top-level `const` bindings are visible to a later classic script). */
export const EXTRACTOR_SCRIPT = `(function(){try{
var q=(typeof Q!=="undefined")?Q:null;
if(!Array.isArray(q))throw new Error("Q is not an array");
var qs=q.map(function(x,i){return{n:i+1,text:String(x.t==null?"":x.t),diagram:typeof x.d==="string"?x.d:"",options:(x.o||[]).map(String),answerIndex:(typeof x.a==="number"&&isFinite(x.a))?x.a:null,explanation:String(x.e==null?"":x.e),widget:typeof x.w==="function"}});
parent.postMessage({ok:true,title:String(document.title||""),questions:qs},"*");
}catch(e){parent.postMessage({ok:false,error:String(e&&e.message||e).slice(0,300)},"*");}})();`;

/** srcdoc = the file with the CSP meta first in <head> and the extractor last in <body>. */
export function buildSandboxDoc(source: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`;
  const head = /<head\b[^>]*>/i.exec(source);
  let doc: string;
  if (head) doc = source.slice(0, head.index + head[0].length) + meta + source.slice(head.index + head[0].length);
  else doc = `<!DOCTYPE html><head>${meta}</head>${source}`;
  const script = `<script>${EXTRACTOR_SCRIPT}</script>`;
  const end = doc.toLowerCase().lastIndexOf("</body>");
  return end < 0 ? doc + script : doc.slice(0, end) + script + doc.slice(end);
}

export type SandboxOutcome = { ok: true; message: Extract<SandboxMessage, { ok: true }> } | { ok: false; error: string };

export function extractInteractive(source: string, timeoutMs = SANDBOX_TIMEOUT_MS): Promise<SandboxOutcome> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts"); // never add allow-same-origin
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none";
    let done = false;
    const finish = (r: SandboxOutcome) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      frame.remove();
      resolve(r);
    };
    const onMessage = (event: MessageEvent) => {
      const msg = acceptSandboxMessage(event, frame.contentWindow);
      if (!msg) return;
      finish(msg.ok ? { ok: true, message: msg } : { ok: false, error: `The file's script failed: ${msg.error}` });
    };
    const timer = setTimeout(() => finish({ ok: false, error: "The file did not finish loading within 5 seconds" }), timeoutMs);
    window.addEventListener("message", onMessage);
    frame.srcdoc = buildSandboxDoc(source);
    document.body.appendChild(frame);
  });
}
