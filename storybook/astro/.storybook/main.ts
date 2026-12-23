// The Astro Storybook: every atom's cases, built into the website at /storybook/astro/. A published Storybook draws
// each Astro story once, when it is built, so its controls are off; the website shows each component live.
import type { StorybookConfig } from "@storybook-astro/framework";
import { fresh } from "../../fresh.js";

const config: StorybookConfig = {
  stories: ["../stories/*.stories.ts"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook-astro/framework", options: { renderMode: "static" } },
  core: { disableTelemetry: true },
  managerHead: fresh,
};

export default config;
