// The browser tests, in Chromium and WebKit: the portrait's pages (every page draws the ring under reduced motion, so
// each frame is still and can be compared pixel for pixel) and the website, built and served under its base path.
import { defineConfig, devices } from "@playwright/test";

const still = { viewport: { width: 800, height: 600 }, deviceScaleFactor: 1, reducedMotion: "reduce" as const };
const portrait = { testDir: "packages/portrait/test/browser", testMatch: "*.spec.ts" };
const website = { testDir: "website/test", testMatch: "*.spec.ts" };

export default defineConfig({
  fullyParallel: true,
  reporter: "line",
  webServer: [
    {
      command: "npx vite --config packages/portrait/test/browser/vite.config.ts",
      url: "http://localhost:4400/test/browser/pages/engine.html",
      reuseExistingServer: false,
    },
    {
      // Astro's preview steps into the background when an agent runs it; --ignore-lock keeps it in the foreground.
      command: "npm run build && npx astro preview --root website --port 4401 --ignore-lock",
      url: "http://localhost:4401/tasos-design-system/",
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [
    { name: "portrait-chromium", ...portrait, use: { ...devices["Desktop Chrome"], ...still, baseURL: "http://localhost:4400" } },
    { name: "portrait-webkit", ...portrait, use: { ...devices["Desktop Safari"], ...still, baseURL: "http://localhost:4400" } },
    { name: "website-chromium", ...website, use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4401" } },
    { name: "website-webkit", ...website, use: { ...devices["Desktop Safari"], baseURL: "http://localhost:4401" } },
  ],
});
