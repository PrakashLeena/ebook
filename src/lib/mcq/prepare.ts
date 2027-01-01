import { interactiveToJson, isInteractiveMcqHtml } from "./interactive";
import { extractInteractive } from "./interactiveSandbox";

/** Vercel rejects request bodies over 4.5 MB; stay under it. */
const BODY_LIMIT = 4_400_000;

export type PreparedMcq = { format: "json" | "html"; source: string; images?: Record<string, string> };

/**
 * Browser-only: turn an MCQ / elaboration HTML file into the upload payload. Interactive files
 * (`const Q=[…]`) run in a locked sandbox iframe (never on the server) and are converted to JSON;
 * static `.q` HTML is sent as is. Widgets / animations (the elaboration part) are dropped, so only
 * the practice content (question, options, answer, explanation text) remains.
 */
export async function prepareMcqSource(source: string): Promise<{ ok: true; data: PreparedMcq } | { ok: false; error: string }> {
  if (!isInteractiveMcqHtml(source)) return { ok: true, data: { format: "html", source } };
  const out = await extractInteractive(source);
  if (!out.ok) return { ok: false, error: out.error };
  const c = interactiveToJson(out.message);
  if (c.problems.length) return { ok: false, error: c.problems.join("; ") };
  const payloadBytes = JSON.stringify({ format: "json", source: c.json, images: c.images }).length;
  if (payloadBytes > BODY_LIMIT) return { ok: false, error: `The converted file is ${(payloadBytes / 1e6).toFixed(1)} MB; the upload limit is about 4.4 MB.` };
  return { ok: true, data: { format: "json", source: c.json, images: c.images } };
}
