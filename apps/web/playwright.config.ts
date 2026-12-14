import { defineConfig } from "@playwright/test";
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:15173";
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname))
  throw new Error("Use the isolated local test stack for synthetic orders and payments.");
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 12_000 },
  workers: 1,
  use: {
    actionTimeout: 12_000,
    baseURL,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
    launchOptions: { executablePath: process.env.E2E_CHROME_PATH || undefined },
  },
  reporter: "list",
});
