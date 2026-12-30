import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  // These need a database, see playwright.db.config.ts.
  testIgnore: "**/*.db.spec.ts",
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: "npm run dev",
    url: baseURL,
    // Fixed replies, so tests are free and need no API key.
    // An empty DATABASE_URL wins over .env.local, so tests never write to the
    // development database. The app works without one.
    env: { FAKE_AI: "1", DATABASE_URL: "" },
  },
});
