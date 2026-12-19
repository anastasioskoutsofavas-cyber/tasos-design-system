// The browser tests: every page draws the ring under reduced motion, so each frame is still and can be compared
// pixel for pixel, in Chromium and in WebKit.
import { defineConfig, devices } from "@playwright/test";

const use = { viewport: { width: 800, height: 600 }, deviceScaleFactor: 1, reducedMotion: "reduce" as const };

export default defineConfig({
  testDir: "packages/word-portrait/test/browser",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  reporter: "line",
  use: { baseURL: "http://localhost:4400" },
  webServer: {
    command: "npx vite --config packages/word-portrait/test/browser/vite.config.ts",
    url: "http://localhost:4400/test/browser/pages/engine.html",
    reuseExistingServer: false,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], ...use } },
    { name: "webkit", use: { ...devices["Desktop Safari"], ...use } },
  ],
});
