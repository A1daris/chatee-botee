import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL },
  webServer: {
    command: "npm run dev",
    url: baseURL,
    // Fixed replies, so tests are free and need no API key.
    env: { FAKE_AI: "1" },
  },
});
