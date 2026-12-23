// The browser tests, in Chromium and WebKit: the portrait's pages (every page draws the ring under reduced motion, so
// each frame is still and can be compared pixel for pixel), the website, built and served under its base path, and
// the twin pages, where the React and the Astro version of every component draw each of its cases (test/twins).
import { defineConfig, devices } from "@playwright/test";
import { BASE } from "./website/address.js";

const still = { viewport: { width: 800, height: 600 }, deviceScaleFactor: 1, reducedMotion: "reduce" as const };
const portrait = { testDir: "packages/portrait/test/browser", testMatch: "*.spec.ts" };
const website = { testDir: "website/test", testMatch: "*.spec.ts" };
const twins = { testDir: "test/twins", testMatch: "*.spec.ts" };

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
      // The checks build everything a step earlier.
      command: `${process.env.CI ? "" : "npm run build && "}npx astro preview --root website --port 4401 --ignore-lock`,
      url: `http://localhost:4401${BASE}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    // The twin pages draw the packages as built, so they follow the build above.
    {
      command: "npx vite --config packages/react/test/page/vite.config.ts",
      url: "http://localhost:4402/",
      reuseExistingServer: false,
    },
    {
      command: "npx astro build --root packages/astro/test/app && npx astro preview --root packages/astro/test/app --port 4403 --ignore-lock",
      url: "http://localhost:4403/cases/glyph/message/",
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: "npx vite build --config test/compiled/vite.config.ts && npx vite preview --config test/compiled/vite.config.ts",
      url: "http://localhost:4405/vue/",
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [
    { name: "portrait-chromium", ...portrait, use: { ...devices["Desktop Chrome"], ...still, baseURL: "http://localhost:4400" } },
    { name: "portrait-webkit", ...portrait, use: { ...devices["Desktop Safari"], ...still, baseURL: "http://localhost:4400" } },
    { name: "website-chromium", ...website, use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4401" } },
    { name: "website-webkit", ...website, use: { ...devices["Desktop Safari"], baseURL: "http://localhost:4401" } },
    { name: "twins-chromium", ...twins, use: { ...devices["Desktop Chrome"], ...still } },
    { name: "twins-webkit", ...twins, use: { ...devices["Desktop Safari"], ...still } },
  ],
});
