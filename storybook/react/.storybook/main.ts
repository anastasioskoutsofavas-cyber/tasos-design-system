// The React Storybook: every atom's cases, built into the website at /storybook/react/.
import type { StorybookConfig } from "@storybook/react-vite";
import { fresh } from "../../fresh.js";

const config: StorybookConfig = {
  stories: ["../stories/*.stories.tsx"],
  addons: ["@storybook/addon-docs"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
  managerHead: fresh,
};

export default config;
