import type { Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

import { addSessionCookie, expect, test } from "./fixtures";

/**
 * docs/20 U3 — bulk upload for Elaborations: 1 notes HTML, 1 chalkboard (HTML + mobile + audio), 1 PDF
 * → three Draft elaborations with the right formats, each opens in admin.
 * Needs E2E_ADMIN_COOKIE (a TEST database) and a storage endpoint that accepts presigned PUTs.
 */
const ADMIN_COOKIE = process.env.E2E_ADMIN_COOKIE;
test.skip(!ADMIN_COOKIE, "set E2E_ADMIN_COOKIE to run the admin bulk-elaboration flow");

/** The shared-metadata <select> inside the label that starts with `name`. */
const field = (p: Page, name: string) => p.locator("label", { hasText: new RegExp(`^${name}`) }).locator("select").first();

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const atom = (type: string, body: number[]) => [...be32(8 + body.length), ...[...type].map((c) => c.charCodeAt(0)), ...body];
/** A tiny but structurally valid .m4a: ftyp + mdat + moov(mvhd, 3 s). */
function m4a(): Buffer {
  const mvhd = atom("mvhd", [0, 0, 0, 0, ...be32(0), ...be32(0), ...be32(1000), ...be32(3000), ...new Array(80).fill(0)]);
  return Buffer.from([...atom("ftyp", [...[..."M4A "].map((c) => c.charCodeAt(0)), 0, 0, 0, 0]), ...atom("mdat", new Array(200).fill(7)), ...atom("moov", mvhd)]);
}
const page = (title: string, audio = false) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${audio ? '<audio src="narration.m4a" preload="auto"></audio>' : ""}</body></html>`;

test("bulk upload: notes + chalkboard (mobile + audio) + PDF → three Draft elaborations", async ({ page: p, context, baseURL }) => {
  test.setTimeout(120_000);
  await addSessionCookie(context, baseURL!, ADMIN_COOKIE!);
  const pdf = Buffer.from(await (await PDFDocument.create().then((d) => (d.addPage([300, 300]), d.save()))));

  await p.goto("/admin/bulk-upload");
  await field(p, "Level").selectOption("al");
  await field(p, "Medium").selectOption("ta");
  await field(p, "Subject").selectOption({ label: "Physics" });
  await field(p, "Category").selectOption({ label: "Elaborations" });

  await expect(p.locator("[data-bulk-elab]")).toContainText("Draft");
  await expect(p.locator("[data-bulk-elab]")).toContainText("Rs 500");
  await expect(p.locator("[data-bulk-elab]")).toContainText("2.0 MB"); // per-file limit is shown

  const tag = Date.now().toString(36);
  await p.locator("[data-bulk-elab-input]").setInputFiles([
    { name: `Notes ${tag} 2019.html`, mimeType: "text/html", buffer: Buffer.from(page("Notes")) },
    { name: `Board ${tag} 2021.html`, mimeType: "text/html", buffer: Buffer.from(page("Board", true)) },
    { name: `Board ${tag} 2021 (mobile).html`, mimeType: "text/html", buffer: Buffer.from(page("Board mobile", true)) },
    { name: `Board ${tag} 2021.m4a`, mimeType: "audio/mp4", buffer: m4a() },
    { name: `Guide ${tag} 2018.pdf`, mimeType: "application/pdf", buffer: pdf },
    { name: "readme.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
  ]);

  const rows = p.locator("[data-elab-group]");
  await expect(rows).toHaveCount(3);
  await expect(p.locator(`[data-elab-group="Notes ${tag} 2019"]`)).toHaveAttribute("data-format", "html-notes");
  await expect(p.locator(`[data-elab-group="Board ${tag} 2021"]`)).toHaveAttribute("data-format", "html-video");
  await expect(p.locator(`[data-elab-group="Guide ${tag} 2018"]`)).toHaveAttribute("data-format", "pdf");
  await expect(p.getByText("Skipped (not .html")).toContainText("readme.txt");
  // The guess can be changed with a dropdown.
  const sel = p.locator(`[data-elab-group="Notes ${tag} 2019"] select[aria-label="Format"]`);
  await sel.selectOption("html-video");
  await expect(p.locator(`[data-elab-group="Notes ${tag} 2019"]`)).toContainText("needs an audio file");
  await sel.selectOption("html-notes");

  await p.locator("[data-bulk-elab-run]").click();
  for (const g of ["Notes", "Board", "Guide"]) {
    await expect(p.locator(`[data-elab-group^="${g} ${tag}"]`)).toHaveAttribute("data-state", "created", { timeout: 60_000 });
  }

  // Each created item opens in admin, as a Draft.
  const links = await p.locator("[data-elab-group] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(links).toHaveLength(3);
  for (const href of links) {
    const res = await p.goto(href);
    expect(res?.status(), href).toBe(200);
    await expect(p.locator("body")).toContainText(/draft/i);
  }
  const elab = links.filter((h) => h.includes("/elaborations/"));
  expect(elab).toHaveLength(2);
  const previewRes = await p.goto(`${elab[0]}/preview`);
  expect(previewRes?.status()).toBe(200);
});

test("a failing group does not stop the others", async ({ page: p, context, baseURL }) => {
  test.setTimeout(120_000);
  await addSessionCookie(context, baseURL!, ADMIN_COOKIE!);
  await p.goto("/admin/bulk-upload");
  await field(p, "Medium").selectOption("ta");
  await field(p, "Subject").selectOption({ label: "Physics" });
  await field(p, "Category").selectOption({ label: "Elaborations" });
  const tag = Date.now().toString(36);
  await p.locator("[data-bulk-elab-input]").setInputFiles([
    { name: `Bad ${tag} 2020.html`, mimeType: "text/html", buffer: Buffer.from('<!DOCTYPE html><html><body><script src="https://evil.example/x.js"></script></body></html>') },
    { name: `Good ${tag} 2020.html`, mimeType: "text/html", buffer: Buffer.from(page("Good")) },
  ]);
  await p.locator("[data-bulk-elab-run]").click();
  await expect(p.locator(`[data-elab-group="Good ${tag} 2020"]`)).toHaveAttribute("data-state", "created", { timeout: 60_000 });
  const bad = p.locator(`[data-elab-group="Bad ${tag} 2020"]`);
  await expect(bad).toHaveAttribute("data-state", "error");
  await expect(bad).toContainText(/script/i);
  await expect(bad.getByRole("button", { name: "Retry" })).toBeVisible();
});
