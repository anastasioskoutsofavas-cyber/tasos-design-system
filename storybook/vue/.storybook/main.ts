// The Vue Storybook: every part's cases, built into the website at /storybook/vue/.
import type { StorybookConfig } from "@storybook/vue3-vite";
import { fresh } from "../../fresh.js";

const config: StorybookConfig = {
  stories: ["../stories/*.stories.ts"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/vue3-vite", options: {} },
  core: { disableTelemetry: true },
  managerHead: fresh,
};

export default config;
