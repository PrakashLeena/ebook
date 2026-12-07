import { beforeEach, describe, expect, it, vi } from "vitest";

import { AUDIO_GUARD, audioTtlSec, buildFrameHtml, frameCsp, injectAudioGuard, injectMobileControls, MOBILE_CONTROLS_PATCH, pickView, stripAudioCrossorigin, watermarkDataUri } from "@/lib/elaborations/frame";

// docs/15 P1.4 / docs/13 C3: GET /api/elaborations/[id]/frame.
class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403,
    public readonly reason: string = status === 401 ? "unauthenticated" : "forbidden",
  ) {
    super("auth");
  }
}
const requireLibraryUser = vi.fn();
const requireAdmin = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  AuthError,
  requireLibraryUser: () => requireLibraryUser(),
  requireAdmin: () => requireAdmin(),
  authReasonCode: (e: AuthError) => (e.reason === "unauthenticated" ? "no_session" : e.reason),
  authErrorResponse: (e: unknown) => {
    if (e instanceof AuthError) return Response.json({ error: "Unauthorized" }, { status: e.status });
    throw e;
  },
}));
const frameItem = vi.fn();
vi.mock("@/lib/elaborations/serve", () => ({ frameItem: (id: string, o: unknown) => frameItem(id, o) }));
const openableIds = vi.fn();
vi.mock("@/lib/library/owned", () => ({ openableIds: (u: string, ids: string[]) => openableIds(u, ids) }));
const getObjectBytes = vi.fn();
vi.mock("@/lib/r2/objects", () => ({ getObjectBytes: (b: string, k: string) => getObjectBytes(b, k) }));
const presignGet = vi.fn();
vi.mock("@/lib/r2/presign", () => ({ presignGet: (b: string, k: string, o: unknown) => presignGet(b, k, o) }));
const rateLimit = vi.fn();
vi.mock("@/lib/security/ratelimit", () => ({ rateLimit: (n: string, id: string) => rateLimit(n, id) }));
vi.mock("@/lib/security/ip", () => ({ clientIp: () => "1.2.3.4", hashIp: () => "iphash" }));

const ID = "0123456789abcdef01234567";
const AUDIO_URL = "https://bucket.acct.r2.cloudflarestorage.com/elab/x/audio.m4a?X-Amz-Signature=abc&X-Amz-Expires=2295";
const PC = `<!DOCTYPE html><html><body><h1>PC</h1><audio id="audio" src="{{AUDIO_URL}}"></audio></body></html>`;
const MOBILE = `<!DOCTYPE html><html><body><h1>MOBILE</h1><audio src="{{AUDIO_URL}}"></audio></body></html>`;
const video = {
  format: "html-video",
  r2Key: `elab/${ID}/aaaaaaaa/index.html`,
  mobileKey: `elab/${ID}/bbbbbbbb/mobile.html`,
  audioKey: `elab/${ID}/cccccccc/audio.m4a`,
  audioMime: "audio/mp4",
  durationSec: 1095,
};

const req = (query = "", ua = "Mozilla/5.0 (Windows NT 10.0)") =>
  new Request(`http://localhost:3000/api/elaborations/${ID}/frame${query}`, { headers: { "user-agent": ua } });
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });
const load = async () => (await import("@/app/api/elaborations/[id]/frame/route")).GET;

beforeEach(() => {
  vi.clearAllMocks();
  requireLibraryUser.mockResolvedValue({ user: { id: "u1", role: "STUDENT", name: "Kavya", email: "kavya@example.lk" } });
  requireAdmin.mockRejectedValue(new AuthError(403));
  frameItem.mockResolvedValue(video);
  openableIds.mockResolvedValue(new Set([ID]));
  rateLimit.mockResolvedValue({ ok: true });
  getObjectBytes.mockImplementation(async (_b: string, key: string) => new TextEncoder().encode(key.endsWith("mobile.html") ? MOBILE : PC));
  presignGet.mockResolvedValue(AUDIO_URL);
});

describe("GET /api/elaborations/[id]/frame", () => {
  it("anonymous → 401 HTML page (not JSON) with a top-window 'Sign in again' back to the viewer", async () => {
    requireLibraryUser.mockRejectedValue(new AuthError(401));
    const res = await (await load())(req("?view=pc&lang=ta"), ctx());
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("x-elab-reason")).toBe("no_session");
    const csp = res.headers.get("content-security-policy")!;
    expect(csp).toMatch(/^sandbox allow-top-navigation-by-user-activation;/);
    expect(csp).not.toContain("allow-scripts");
    const html = await res.text();
    expect(html).not.toMatch(/^\s*\{/);
    expect(html).toContain('lang="ta"');
    expect(html).toContain("மீண்டும் உள்நுழையுங்கள்");
    expect(html).toContain(`href="/ta/login?next=${encodeURIComponent(`/ta/library/elaboration/${ID}`)}" target="_top"`);
    expect(html).not.toContain("<script");
    expect(getObjectBytes).not.toHaveBeenCalled();
  });

  it("device limit → 401 page explaining the 2-device rule", async () => {
    requireLibraryUser.mockRejectedValue(new AuthError(401, "device_limit"));
    const res = await (await load())(req("?lang=en"), ctx());
    expect(res.status).toBe(401);
    expect(res.headers.get("x-elab-reason")).toBe("device_limit");
    const html = await res.text();
    expect(html).toContain("2 other devices");
    expect(html).toContain("Sign in again");
  });

  it("paid and not owned → 403 page with Buy (viewer → teaser), nothing read", async () => {
    openableIds.mockResolvedValue(new Set());
    const res = await (await load())(req("?lang=si"), ctx());
    expect(res.status).toBe(403);
    expect(res.headers.get("x-elab-reason")).toBe("not_owned");
    const html = await res.text();
    expect(html).toContain(`href="/si/library/elaboration/${ID}" target="_top"`);
    expect(html).toContain("මිලදී ගන්න");
    expect(getObjectBytes).not.toHaveBeenCalled();
    expect(presignGet).not.toHaveBeenCalled();
  });

  it("free (signed in) or owned → 200 with the sandbox CSP and no-store / noindex", async () => {
    const res = await (await load())(req("?view=pc"), ctx());
    expect(res.status).toBe(200);
    expect(openableIds).toHaveBeenCalledWith("u1", [ID]);
    expect(frameItem).toHaveBeenCalledWith(ID, { preview: false });
    const csp = res.headers.get("content-security-policy")!;
    expect(csp).toMatch(/^sandbox allow-scripts;/);
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("media-src https://bucket.acct.r2.cloudflarestorage.com");
    expect(csp).toContain("https://fonts.googleapis.com");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("replaces {{AUDIO_URL}} with a presigned URL valid for duration + 20 min, and adds the watermark", async () => {
    const res = await (await load())(req("?view=pc&t=120"), ctx());
    const html = await res.text();
    expect(html).not.toContain("{{AUDIO_URL}}");
    expect(html).toContain(`src="${AUDIO_URL.replace(/&/g, "&amp;")}"`);
    expect(presignGet).toHaveBeenCalledWith("private", video.audioKey, { ttlSeconds: 1095 + 1200, contentType: "audio/mp4" });
    expect(html).toContain("__slb_wm");
    expect(html).toContain(encodeURIComponent("kavya@example.lk"));
    expect(html).toContain('"start":120');
    expect(html.indexOf("__slb_wm")).toBeLessThan(html.indexOf("</body>"));
  });

  it("serves mobile.html only for view=mobile (or a phone UA on auto) when one exists", async () => {
    const GET = await load();
    expect(await (await GET(req("?view=mobile"), ctx())).text()).toContain("MOBILE");
    expect(await (await GET(req("?view=pc"), ctx())).text()).toContain("<h1>PC</h1>");
    expect(await (await GET(req("", "Mozilla/5.0 (Linux; Android 12) Mobile"), ctx())).text()).toContain("MOBILE");
    expect(await (await GET(req(""), ctx())).text()).toContain("<h1>PC</h1>");
    frameItem.mockResolvedValue({ ...video, mobileKey: undefined });
    expect(await (await GET(req("?view=mobile"), ctx())).text()).toContain("<h1>PC</h1>");
  });

  it("notes have no audio: no presign, media-src 'none'", async () => {
    frameItem.mockResolvedValue({ format: "html-notes", r2Key: video.r2Key });
    const res = await (await load())(req(), ctx());
    expect(res.status).toBe(200);
    expect(presignGet).not.toHaveBeenCalled();
    expect(res.headers.get("content-security-policy")).toContain("media-src 'none'");
  });

  it("a fresh admin previews drafts without an entitlement; unknown / archived → 404", async () => {
    requireLibraryUser.mockResolvedValue({ user: { id: "a1", role: "ADMIN", name: "Admin", email: "a@x.lk" } });
    requireAdmin.mockResolvedValue({ id: "a1" });
    const res = await (await load())(req(), ctx());
    expect(res.status).toBe(200);
    expect(frameItem).toHaveBeenCalledWith(ID, { preview: true });
    expect(openableIds).not.toHaveBeenCalled();
    frameItem.mockResolvedValue(null);
    const gone = await (await load())(req(), ctx());
    expect(gone.status).toBe(404);
    expect(gone.headers.get("x-elab-reason")).toBe("not_found");
    expect(await gone.text()).toContain("isn't available");
    expect((await (await load())(req(), ctx("nope"))).status).toBe(404);
  });

  it("rate limited → 429 with Retry-After", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    const res = await (await load())(req("?view=pc&lang=en"), ctx());
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(res.headers.get("x-elab-reason")).toBe("rate_limited");
    const html = await res.text();
    // "Try again" reloads the frame itself (no target="_top")
    expect(html).toContain(`href="/api/elaborations/${ID}/frame?view=pc&amp;lang=en">Try again</a>`);
  });
});

describe("frame helpers", () => {
  it("picks the page", () => {
    expect(pickView("mobile", false, null)).toBe("pc");
    expect(pickView("mobile", true, null)).toBe("mobile");
    expect(pickView("auto", true, "iPhone")).toBe("mobile");
    expect(pickView("auto", true, "Windows")).toBe("pc");
  });

  it("audio TTL is duration + 20 min (1 h 20 min when unknown, ≤ 7 days)", () => {
    expect(audioTtlSec(600)).toBe(1800);
    expect(audioTtlSec(undefined)).toBe(4800);
    expect(audioTtlSec(10 * 24 * 3600)).toBe(7 * 24 * 3600);
  });

  it("escapes the watermark text and the script config", () => {
    const uri = watermarkDataUri({ name: '<img src=x onerror="a">', email: "e@x.lk", date: "06 Dec 2026" });
    expect(decodeURIComponent(uri)).toContain("&lt;img src=x onerror=&quot;a&quot;&gt;");
    const html = buildFrameHtml("<html><body></body></html>", { watermark: { name: "</script><script>alert(1)</script>", email: "", date: "" } });
    expect(html).not.toContain("</script><script>alert(1)");
    expect(frameCsp()).toContain("media-src 'none'");
  });
});

describe("audio guard (docs/16 F1)", () => {
  const page = `<!DOCTYPE html><html lang="ta"><head><meta charset="utf-8"><script>var early=1;</script></head><body><audio id="audio" crossorigin="anonymous" preload="auto" src="{{AUDIO_URL}}"></audio><script>late()</script></body></html>`;

  it("is the first element inside <head>, before any page script", () => {
    const html = buildFrameHtml(page, { audioUrl: AUDIO_URL, watermark: { name: "", email: "", date: "" } });
    const headOpen = html.indexOf("<head>") + "<head>".length;
    expect(html.slice(headOpen, headOpen + AUDIO_GUARD.length)).toBe(AUDIO_GUARD);
    expect(html.indexOf(AUDIO_GUARD)).toBeLessThan(html.indexOf("var early=1"));
    expect(html.match(/createMediaElementSource/g)).toHaveLength(1);
    // the protection script still goes before </body>
    expect(html.indexOf("__slb_wm")).toBeGreaterThan(html.indexOf("late()"));
  });

  it("works without <head> (and without <html>)", () => {
    expect(injectAudioGuard("<html><body>x</body></html>")).toBe(`<html><head>${AUDIO_GUARD}</head><body>x</body></html>`);
    expect(injectAudioGuard("<!doctype html><p>x</p>")).toBe(`<!doctype html>${AUDIO_GUARD}<p>x</p>`);
    expect(injectAudioGuard('<head data-x="1"><title>t</title>')).toBe(`<head data-x="1">${AUDIO_GUARD}<title>t</title>`);
  });

  it("strips crossorigin from <audio> / <source> only", () => {
    expect(stripAudioCrossorigin('<audio crossorigin="anonymous" src="a"></audio>')).toBe('<audio src="a"></audio>');
    expect(stripAudioCrossorigin("<audio controls crossorigin><source crossorigin=use-credentials src=b></audio>")).toBe("<audio controls><source src=b></audio>");
    const link = '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>';
    expect(stripAudioCrossorigin(link)).toBe(link);
    const html = buildFrameHtml(page, { audioUrl: AUDIO_URL, watermark: { name: "", email: "", date: "" } });
    expect(html).not.toMatch(/<audio[^>]*crossorigin/i);
  });
});

describe("mobile chalkboard controls (docs/17)", () => {
  const wm = { name: "", email: "", date: "" };
  const count = (s: string) => s.split('id="__slb_mobile"').length - 1;

  it("is injected before </body> when the page has the chalkboard #controls bar", () => {
    const html = buildFrameHtml('<html><body><div id="controls"><button id="btnPlay">▶</button></div></body></html>', { watermark: wm });
    expect(count(html)).toBe(1);
    expect(html.indexOf('id="__slb_mobile"')).toBeLessThan(html.search(/<\/body>/));
    expect(html).toContain(MOBILE_CONTROLS_PATCH);
  });

  it("is injected when the page has the #startOverlay (and only once with both)", () => {
    const html = buildFrameHtml('<html><body><div id="startOverlay"><button id="bigStart">▶ Start</button></div><div id="controls"></div></body></html>', { watermark: wm });
    expect(count(html)).toBe(1);
  });

  it("is not injected into other pages (e.g. HTML notes)", () => {
    const html = buildFrameHtml('<html><body><h1>Notes</h1><div id="controls-panel"></div></body></html>', { watermark: wm });
    expect(count(html)).toBe(0);
    expect(html).not.toContain("__slb_start");
  });

  it("is idempotent", () => {
    const once = injectMobileControls('<body><div id="controls"></div></body>');
    expect(injectMobileControls(once)).toBe(once);
  });

  it("works without a </body> tag", () => {
    expect(count(injectMobileControls('<div id="startOverlay"></div>'))).toBe(1);
  });
});
