import { resolve } from "node:path";

import { addSessionCookie, expect, test } from "./fixtures";

/**
 * docs/20 U4 — Interactive MCQ HTML import, end to end (admin → preview → draft → publish → practice).
 * Needs E2E_ADMIN_COOKIE ("name=value" of an ADMIN session in a TEST database) and a local server
 * whose site origin is the one under test. Optional MCQ_FILE runs the same flow with the real file.
 */
const ADMIN_COOKIE = process.env.E2E_ADMIN_COOKIE;
const FILE = process.env.MCQ_FILE ?? resolve(process.cwd(), "tests/fixtures/mcq/interactive-mini.html");
const EXPECT_Q = Number(process.env.MCQ_EXPECT_Q ?? 3);

test.skip(!ADMIN_COOKIE, "set E2E_ADMIN_COOKIE to run the admin MCQ flow");

test("upload Interactive MCQ HTML → preview → draft → publish → practice → score", async ({ page, context, baseURL }) => {
  test.setTimeout(240_000);
  await addSessionCookie(context, baseURL!, ADMIN_COOKIE!);

  // Clean slate: remove sets left by an earlier run (test database only).
  const headers = { origin: new URL(baseURL!).origin };
  const listed = (await (await page.request.get("/api/admin/mcq", { headers })).json()) as { data?: { sets: { id: string }[] }; sets?: { id: string }[] };
  for (const set of listed.data?.sets ?? listed.sets ?? []) await page.request.delete(`/api/admin/mcq/${set.id}`, { headers });

  await page.goto("/admin/mcq/new");
  const select = page.getByRole("combobox", { name: "Past paper" });
  await expect.poll(async () => select.locator("option").count(), { timeout: 20_000 }).toBeGreaterThan(1);
  const first = select.locator("option").nth(1);
  await select.selectOption(await first.getAttribute("value"));

  await page.locator("[data-mcq-file]").setInputFiles(FILE);
  const detected = page.locator("[data-mcq-interactive]");
  await expect(detected).toBeVisible({ timeout: 30_000 });
  await expect(detected).toContainText("Interactive MCQ HTML detected: questions are extracted in a sandbox.");
  await expect(detected).toContainText(`Found ${EXPECT_Q} questions`);
  console.log(`INTERACTIVE: ${(await detected.textContent())?.trim()}`);

  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText(`3 · Preview — ${EXPECT_Q} questions`)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-mcq-banner]")).toContainText("Check answers against the marking scheme before publishing.");
  await expect(page.getByText("Interactive widgets are not used in Practice")).toBeVisible();
  const rows = await page.locator("table").first().locator(":scope > tbody > tr").count();
  expect(rows).toBe(EXPECT_Q);
  const svgs = await page.locator("table svg").count();
  const imgs = await page.locator("table img").count();
  console.log(`PREVIEW: rows=${rows} svg=${svgs} img=${imgs}`);
  expect(svgs).toBeGreaterThan(0);
  const issues = await page.locator("ul.flex.flex-col.gap-1.text-sm li").allTextContents();
  console.log(`ISSUES (${issues.length}):\n${issues.slice(0, 60).join("\n")}`);
  expect(await page.locator("li.text-margin").count(), "no errors").toBe(0);
  await page.screenshot({ path: "test-results/mcq-interactive-preview.png", fullPage: false });

  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL("**/admin/mcq", { timeout: 60_000 });
  const row = page.locator("table tbody tr").first();
  await expect(row).toContainText("draft");
  await row.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(row).toContainText("published", { timeout: 20_000 });
  const href = await row.getByRole("link").first().getAttribute("href");
  expect(href).toMatch(/^\/(ta|en|si)\/practice\//);

  await page.goto(href!);
  await page.locator("[data-practice-start]").click();
  await expect(page.locator("[data-practice-clock]")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[data-practice-question]").first()).toBeVisible();
  // Q1 correct (key 2), Q2 correct (key 1) in the 3-question fixture; Q3 left wrong.
  if (EXPECT_Q === 3) {
    await page.getByRole("radio").nth(1).click();
    await page.getByRole("button", { name: /^(அடுத்தது|Next|ඊළඟ)/ }).click();
    await page.getByRole("radio").nth(0).click();
    await page.getByRole("button", { name: /^(அடுத்தது|Next|ඊළඟ)/ }).click();
    await page.getByRole("radio").nth(0).click();
  } else {
    await page.getByRole("radio").nth(1).click();
  }
  await page.getByRole("button", { name: /^(சமர்ப்பி|Submit|ඉදිරිපත්)/ }).first().click();
  await page.locator("[data-practice-confirm]").click();
  const score = page.locator("[data-practice-score]");
  await expect(score).toBeVisible({ timeout: 20_000 });
  await expect(score).toContainText(`/${EXPECT_Q}`);
  if (EXPECT_Q === 3) await expect(score).toContainText("2/3");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
