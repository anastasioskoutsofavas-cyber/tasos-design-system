// The Figma kit's browser tests: the kit that Nostos' skill writes from this system's Storybook. They start no server, so
// they have a config of their own: the main one starts five. Run: npm run test:kit
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "figma/**/*.spec.ts",
  fullyParallel: true,
  timeout: 120_000, // only for what hangs: a slow computer needs its time
  reporter: "line",
});
