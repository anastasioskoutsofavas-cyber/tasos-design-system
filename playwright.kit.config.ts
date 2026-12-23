// The Figma kit's browser tests: what the skill measures, on small pages of its own, and the kit it writes from this
// system's Storybook. They start no server, so they have a config of their own: the main one starts five.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: ["skills/**/*.spec.ts", "figma/**/*.spec.ts"],
  fullyParallel: true,
  reporter: "line",
});
