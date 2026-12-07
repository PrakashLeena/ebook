import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { buildFrameHtml, frameCsp } from "../../src/lib/elaborations/frame";
import { withAudioPlaceholder } from "../../src/lib/elaborations/html";
import { expect, test } from "./fixtures";

/**
 * docs/16 F1 — the chalkboard video must be audible inside our sandboxed frame.
 *
 * Reproduces production without a server: a viewer page embeds the frame in
 * <iframe sandbox="allow-scripts"> (opaque origin), the frame carries our real CSP and the HTML is
 * built by buildFrameHtml(), and the audio comes from another origin WITHOUT CORS headers (like a
 * presigned R2 URL). Uses the owner's 2021 file from the git-ignored `elaborations/` folder
 * (paid content is never committed) — skipped when it isn't on this machine. The audio is a
 * generated WAV so the check doesn't depend on the browser's AAC support.
 */
const SOURCE = path.join(process.cwd(), "elaborations", "2021", "2021 Physics Chalkboard Animation.html");
const VIEWER = "https://viewer.elab.test/viewer";
const FRAME = "https://viewer.elab.test/frame";
const AUDIO = "https://media.elab.test/audio.wav?X-Amz-Signature=x";

/** 20 s of a quiet 220 Hz tone, 8 kHz mono 16-bit PCM. */
function wav(seconds = 20, rate = 8000): Buffer {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 3000), 44 + i * 2);
  return buf;
}

test.skip(!existsSync(SOURCE), "owner's 2021 chalkboard file not present (git-ignored content)");

test("elab audio | 2021 chalkboard plays (unmuted, advancing) in the sandboxed frame", async ({ page }) => {
  const stored = withAudioPlaceholder(readFileSync(SOURCE, "utf8")).html; // what finalize stores
  const html = buildFrameHtml(stored, { audioUrl: AUDIO, watermark: { name: "Test", email: "t@example.lk", date: "07 Dec 2026" } });
  const audio = wav();

  await page.route("https://viewer.elab.test/**", (route) => {
    if (route.request().url() === FRAME)
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "Content-Security-Policy": frameCsp("https://media.elab.test") }, body: html });
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><html><body style="margin:0"><iframe id="f" src="${FRAME}" sandbox="allow-scripts" allow="autoplay; fullscreen" style="width:1280px;height:720px;border:0"></iframe></body></html>`,
    });
  });
  // No Access-Control-Allow-Origin: exactly the case that silenced the Web Audio graph.
  await page.route("https://media.elab.test/**", (route) =>
    route.fulfill({ status: 200, contentType: "audio/wav", headers: { "Accept-Ranges": "none" }, body: audio }),
  );
  await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ status: 200, contentType: "text/css", body: "" }));

  await page.setViewportSize({ width: 1300, height: 760 });
  await page.goto(VIEWER);
  const frame = page.frameLocator("#f");
  await frame.locator("#bigStart").click();

  const state = () =>
    frame.locator("body").evaluate(() => {
      const a = document.getElementById("audio") as HTMLAudioElement;
      return { paused: a.paused, muted: a.muted, volume: a.volume, t: a.currentTime, src: a.currentSrc };
    });

  await expect.poll(async () => (await state()).t, { timeout: 15_000 }).toBeGreaterThan(0.3);
  const first = await state();
  await page.waitForTimeout(1200);
  const later = await state();
  expect(first.src).toContain("media.elab.test");
  expect(later.paused).toBe(false);
  expect(later.muted).toBe(false);
  expect(later.volume).toBeGreaterThan(0);
  expect(later.t).toBeGreaterThan(first.t);
  // The guard ran before the page script: Web Audio never captured the element.
  const guarded = await frame.locator("body").evaluate(() => {
    try {
      new AudioContext().createMediaElementSource(document.getElementById("audio") as HTMLAudioElement);
      return false;
    } catch {
      return true;
    }
  });
  expect(guarded).toBe(true);
});
