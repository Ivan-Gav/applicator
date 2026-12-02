import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

// Same precedence rules as the app itself, so the setup project sees the
// Supabase URL and the service role key from .env.local. CI provides them as
// real environment variables, which take priority over the files.
loadEnvConfig(process.cwd());

const isCI = Boolean(process.env.CI);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // One `next dev` cannot serve more at once within the time limits.
  workers: isCI ? undefined : 2,
  // A cold `next dev` compiles a server action on its first call.
  expect: { timeout: isCI ? 5_000 : 10_000 },
  reporter: isCI ? [["html", { open: "never" }], ["github"]] : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: isCI ? "npm run start" : "npm run dev",
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
