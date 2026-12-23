// The Angular Storybook: every part's cases, built into the website at /storybook/angular/. Its stories are drawn by
// Angular itself, in Storybook's plain HTML page: Storybook's own Angular build needs Angular's whole webpack toolchain.
import type { StorybookConfig } from "@storybook/html-vite";
import { fresh } from "../../fresh.js";

const config: StorybookConfig = {
  stories: ["../stories/*.stories.ts"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/html-vite", options: {} },
  core: { disableTelemetry: true },
  managerHead: fresh,
};

export default config;
