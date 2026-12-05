import { defineConfig, devices } from "@playwright/test";

/**
 * E2E + layout matrix (docs/11 §3.4). Chromium only: the matrix checks layout, not engines.
 *
 * CI (.github/workflows/playwright.yml) seeds MongoDB, runs `next build`, then this config starts
 * `next start`. Locally an already running server on :3000 is reused (`npm run dev` or `npm start`);
 * PW_BASE_URL points the tests at another origin.
 */
const baseURL = process.env.PW_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  reporter: [
    [process.env.CI ? "dot" : "list"],
    ["html", { open: "never" }],
    ["./tests/e2e/matrix-reporter.ts"],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PW_BASE_URL
    ? undefined
    : {
        command: process.env.CI ? "npm run start -- -H 127.0.0.1 -p 3000" : "npm run dev -- --hostname 127.0.0.1",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
