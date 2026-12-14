import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

export default defineConfig({
  testDir: "./tests",
  // Retries are what turn a pass-on-retry into status "flaky" in the report.
  retries: 2,
  reporter: [
    ["list"],
    // The report the triage agent reads. playwright-report/ is gitignored.
    ["json", { outputFile: "playwright-report/report.json" }],
  ],
  use: { baseURL: BASE_URL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm exec vite",
    url: BASE_URL,
    reuseExistingServer: process.env.CI === undefined,
  },
});
