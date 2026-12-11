import { addSessionCookie, expect, test } from "./fixtures";

/**
 * docs/20 U7 — Admin → Resources grouped by subject. Needs E2E_ADMIN_COOKIE (a TEST database with
 * seeded resources); the bulk-action test restores what it changes.
 */
const ADMIN_COOKIE = process.env.E2E_ADMIN_COOKIE;
test.skip(!ADMIN_COOKIE, "set E2E_ADMIN_COOKIE to run the admin resources flow");

test.beforeEach(async ({ context, baseURL }) => {
  await addSessionCookie(context, baseURL!, ADMIN_COOKIE!);
});

const counts = (t: string) => {
  const m = /(\d+) papers?\s*·\s*(\d+) files?/.exec(t);
  return { papers: Number(m?.[1]), files: Number(m?.[2]) };
};

test("grouped by subject by default: one section per subject with paper + file counts", async ({ page }) => {
  await page.goto("/admin/resources");
  const groups = page.locator("[data-resource-group]");
  expect(await groups.count()).toBeGreaterThan(1);
  await expect(page.locator("[data-view-toggle]")).toContainText("Flat list");

  let sum = 0;
  for (const g of await groups.all()) {
    const { papers, files } = counts((await g.locator("[data-group-count]").textContent()) ?? "");
    expect(files).toBeGreaterThan(0);
    expect(papers).toBeLessThanOrEqual(files);
    sum += files;
    if ((await g.getAttribute("data-open")) === "1" && files <= 50) {
      // Open section: the rows listed are exactly the files counted in its header.
      await expect(g.locator("tbody tr")).toHaveCount(files);
      // …and the paper count leaves out marking schemes and answers.
      const parts = await g.locator("tbody tr td:nth-child(7)").allTextContents();
      expect(parts.filter((p) => !["marking-scheme", "answers"].includes(p.trim())).length).toBe(papers);
    }
  }
  await expect(page.locator("[data-view-toggle]")).toContainText(`${sum} files`);
});

test("Flat list is the old long list and keeps the filters in the URL", async ({ page }) => {
  await page.goto("/admin/resources?view=flat");
  await expect(page.locator("[data-resource-group]")).toHaveCount(0);
  expect(await page.locator("tbody tr").count()).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Grouped by subject" }).click();
  await expect(page.locator("[data-resource-group]").first()).toBeVisible();
});

test("filter to Physics → only Physics (filters live in the URL and survive a reload)", async ({ page }) => {
  await page.goto("/admin/resources");
  const subject = page.getByRole("combobox", { name: "subject" });
  const value = await subject.locator("option", { hasText: /^Physics/ }).first().getAttribute("value");
  expect(value).toBeTruthy();
  await subject.selectOption(value!);
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(new RegExp(`subject=${value}`));
  const groups = page.locator("[data-resource-group]");
  await expect(groups).toHaveCount(1);
  await expect(groups.first()).toContainText("Physics");
  const subjects = await groups.first().locator("tbody tr td:nth-child(4)").allTextContents();
  expect(subjects.length).toBeGreaterThan(0);
  expect(new Set(subjects.map((s) => s.trim()))).toEqual(new Set(["Physics"]));
  await page.reload();
  await expect(page.locator("[data-resource-group]")).toHaveCount(1);
  // Title search narrows further.
  await page.goto(`/admin/resources?subject=${value}&q=zzzz-no-such-title`);
  await expect(page.getByText("No resources match these filters.")).toBeVisible();
});

test("bulk unpublish inside one group changes only that group", async ({ page, request, baseURL }) => {
  await page.goto("/admin/resources");
  const target = page.locator("[data-resource-group]", { hasText: "Physics" }).first();
  await expect(target).toBeVisible();
  const open = await target.getAttribute("data-open");
  if (open !== "1") await target.getByRole("link").first().click();
  const section = page.locator("[data-resource-group]", { hasText: "Physics" }).first();
  await expect(section.locator("tbody tr").first()).toBeVisible();
  const wasPublished = await section.locator("tbody tr").evaluateAll((trs) => trs.filter((t) => /published/.test(t.textContent ?? "")).map((t) => t.querySelector("a")!.getAttribute("href")!.split("/").pop()!));
  expect(wasPublished.length).toBeGreaterThan(0);

  // Snapshot of every other section's statuses.
  const others = async () =>
    page.locator("[data-resource-group]").evaluateAll((els) =>
      els.filter((e) => !(e.getAttribute("data-resource-group") ?? "").includes("Physics")).map((e) => [e.getAttribute("data-resource-group"), [...e.querySelectorAll("tbody tr")].map((r) => (r.textContent ?? "").match(/published|draft|archived/)?.[0]).join(",")]),
    );
  const before = await others();

  try {
    await section.locator("[data-select-group]").check();
    const done = page.waitForResponse((r) => r.url().includes("/api/admin/resources/actions") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Unpublish", exact: true }).click();
    expect((await done).status()).toBe(200);
    await expect(section.locator("tbody tr", { hasText: "published" })).toHaveCount(0, { timeout: 20_000 });
    await page.reload();
    const after = await others();
    expect(after).toEqual(before); // nothing outside Physics changed
    const phys = page.locator("[data-resource-group]", { hasText: "Physics" }).first();
    await expect(phys.locator("tbody tr", { hasText: "published" })).toHaveCount(0);
  } finally {
    // Restore: publish what was published before (same origin header the app uses).
    const back = await request.post("/api/admin/resources/actions", { data: { ids: wasPublished, action: "publish" }, headers: { origin: new URL(baseURL!).origin, cookie: `${ADMIN_COOKIE}` } });
    expect(back.status(), await back.text()).toBe(200);
  }
});

test("phones: each subject is a stacked card with no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/admin/resources");
  await expect(page.locator("[data-resource-group]").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
