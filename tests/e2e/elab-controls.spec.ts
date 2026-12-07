import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { devices, type FrameLocator, type Page } from "@playwright/test";

import { buildFrameHtml, frameCsp } from "../../src/lib/elaborations/frame";
import { withAudioPlaceholder } from "../../src/lib/elaborations/html";
import { expect, test } from "./fixtures";

/**
 * docs/17 — chalkboard video controls on phones. The owner's 2021 file (git-ignored content;
 * skipped when absent) is built with buildFrameHtml() and served with the real frame CSP inside a
 * sandbox="allow-scripts" iframe filling the phone screen. Checks: ▶ Start works, every control
 * is inside the viewport, Play/Pause toggles twice, and still toggles after the bar auto-hid.
 */
const SOURCE = path.join(process.cwd(), "elaborations", "2021", "2021 Physics Chalkboard Animation.html");
const VIEWER = "https://viewer.elab.test/viewer";
const FRAME = "https://viewer.elab.test/frame";
const AUDIO = "https://media.elab.test/audio.wav?X-Amz-Signature=x";
const CONTROLS = ["#btnPlay", "#btnAudio", "#btnStart", "#btnLayout", "#seek"] as const;

/** 30 s of silence, 8 kHz mono 16-bit PCM (only playback state matters here). */
function wav(seconds = 30, rate = 8000): Buffer {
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
  return buf;
}

test.skip(!existsSync(SOURCE), "owner's 2021 chalkboard file not present (git-ignored content)");

async function open(page: Page): Promise<FrameLocator> {
  const stored = withAudioPlaceholder(readFileSync(SOURCE, "utf8")).html;
  const html = buildFrameHtml(stored, { audioUrl: AUDIO, watermark: { name: "Test", email: "t@example.lk", date: "07 Dec 2026" } });
  await page.route("https://viewer.elab.test/**", (route) => {
    if (route.request().url() === FRAME)
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "Content-Security-Policy": frameCsp("https://media.elab.test") }, body: html });
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><iframe id="f" src="${FRAME}" sandbox="allow-scripts" allow="autoplay; fullscreen" style="display:block;width:100vw;height:100dvh;border:0"></iframe></body></html>`,
    });
  });
  await page.route("https://media.elab.test/**", (route) => route.fulfill({ status: 200, contentType: "audio/wav", body: wav() }));
  await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ status: 200, contentType: "text/css", body: "" }));
  await page.goto(VIEWER);
  return page.frameLocator("#f");
}

/** Tap the centre of an element inside the frame (page coordinates), like a finger would. */
async function tap(page: Page, frame: FrameLocator, selector: string) {
  const box = await frame.locator(selector).boundingBox();
  expect(box, `${selector} has a box`).not.toBeNull();
  await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

const playing = (frame: FrameLocator) => frame.locator("body").evaluate(() => !(document.getElementById("audio") as HTMLAudioElement).paused);

const PHONES = [
  { name: "Pixel 5", device: devices["Pixel 5"], landscape: false },
  { name: "iPhone 13", device: devices["iPhone 13"], landscape: false },
  { name: "Pixel 5 landscape", device: devices["Pixel 5 landscape"], landscape: true },
] as const;

for (const { name, device } of PHONES) {
  // Chromium project: keep viewport / UA / touch / scale; the device's browser type can't change per group.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = device;
  test.describe(`elab controls | ${name}`, () => {
    test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

    test("Start, controls on screen, Play toggles (also after auto-hide)", async ({ page }) => {
      const frame = await open(page);

      // Big ▶ Start (the patch's button) starts the lesson and the overlay goes away.
      const start = frame.locator("#__slb_start");
      await expect(start).toBeVisible();
      await tap(page, frame, "#__slb_start");
      await expect(frame.locator("#startOverlay")).toBeHidden();
      await expect(start).toBeHidden();
      await expect.poll(() => playing(frame), { timeout: 10_000 }).toBe(true);

      // Every control fits inside the phone screen.
      const vw = viewport.width;
      const vh = viewport.height;
      for (const sel of CONTROLS) {
        const box = await frame.locator(sel).boundingBox();
        expect(box, `${sel} rendered`).not.toBeNull();
        expect(box!.x, `${sel} left edge`).toBeGreaterThanOrEqual(0);
        expect(box!.y, `${sel} top edge`).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, `${sel} right edge`).toBeLessThanOrEqual(vw + 0.5);
        expect(box!.y + box!.height, `${sel} bottom edge`).toBeLessThanOrEqual(vh + 0.5);
      }

      // Play / Pause toggles twice.
      await tap(page, frame, "#btnPlay");
      await expect.poll(() => playing(frame)).toBe(false);
      await tap(page, frame, "#btnPlay");
      await expect.poll(() => playing(frame)).toBe(true);

      // The bar auto-hides while playing; a tap still reaches Play / Pause.
      await expect(frame.locator("#controls")).toHaveClass(/\bhide\b/, { timeout: 6_000 });
      await tap(page, frame, "#btnPlay");
      await expect.poll(() => playing(frame)).toBe(false);
    });
  });
}
