// The Svelte Storybook: every part's cases, built into the website at /storybook/svelte/.
import type { StorybookConfig } from "@storybook/svelte-vite";
import { fresh } from "../../fresh.js";

const config: StorybookConfig = {
  stories: ["../stories/*.stories.ts"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/svelte-vite", options: {} },
  core: { disableTelemetry: true },
  managerHead: fresh,
};

export default config;
