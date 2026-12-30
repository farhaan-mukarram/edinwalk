import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:5199";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts", // Vitest would also pick up .spec or .test files
  fullyParallel: true,
  timeout: 30_000,
  expect: { timeout: 10_000 }, // planning takes a few seconds on a slow computer
  use: { baseURL, channel: "chrome" }, // already installed on GitHub's machines
  webServer: {
    // The development server, as production builds have no AI to test
    command: "npm run dev -- --port 5199 --strictPort",
    url: baseURL,
    env: { VITE_OPENAI_API_KEY: "test-key" }, // used instead of the real key in .env
  },
});
