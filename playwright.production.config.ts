import { defineConfig, devices } from "@playwright/test";
import { PRODUCTION_APP_URL, PRODUCTION_SUPABASE_URL } from "./e2e/support/production";

// No .env.local: its service role key and local URL must not reach this run.
process.env.NEXT_PUBLIC_SUPABASE_URL = PRODUCTION_SUPABASE_URL;

/**
 * The tests tagged "@production-safe", against the deployed app: no setup
 * project, no service role, no server of our own.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  grep: /@production-safe/,
  fullyParallel: true,
  workers: 2,
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL: PRODUCTION_APP_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
