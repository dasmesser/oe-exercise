import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:8792",
  },
  webServer: {
    command: "npx wrangler dev --port 8792 --ip 127.0.0.1",
    url: "http://127.0.0.1:8792/command",
    reuseExistingServer: false,
    timeout: 90_000,
  },
});
