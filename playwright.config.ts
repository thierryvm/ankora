import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    locale: "fr-BE",
    timezoneId: "Europe/Brussels",
    // The service worker reloads the page when it takes over, which races with the tests.
    serviceWorkers: "block",
    trace: "off",
  },
  projects: [
    { name: "public", testMatch: /(public|landing)\.spec\.ts/ },
    { name: "authenticated", testMatch: /(authenticated|security|money|statement|mobile|notifications|transfer-undo|analytics|profile|safe-actions|envelopes)\.spec\.ts/ },
  ],
  webServer: [
    {
      command: "node e2e/fake-supabase.mjs",
      url: "http://127.0.0.1:5999",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run start",
      url: "http://localhost:3000/mentions-legales",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { ANKORA_ADMIN_EMAIL: "admin@example.com" },
    },
  ],
});
