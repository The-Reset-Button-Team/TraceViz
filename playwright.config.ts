import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "corepack pnpm --filter @traceviz/api exec tsx src/dev-e2e.ts",
      port: 3001,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "corepack pnpm dev:web",
      port: 5173,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
