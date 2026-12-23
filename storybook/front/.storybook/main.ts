// The front door: one Storybook whose sidebar holds the other five, each published beside it on the website.
import type { StorybookConfig } from "@storybook/html-vite";
import { BASE } from "../../../website/address.js";
import { fresh } from "../../fresh.js";

/** Where the website serves the Storybooks; the front door is at this address itself. */
const HOME = `${BASE}storybook`;
const books = { React: "by hand", Astro: "by hand", Vue: "compiled", Svelte: "compiled", Angular: "compiled" };

const config: StorybookConfig = {
  stories: ["../stories/*.stories.ts"],
  framework: { name: "@storybook/html-vite", options: {} },
  core: { disableTelemetry: true },
  managerHead: fresh,
  refs: Object.fromEntries(
    Object.entries(books).map(([name, how]) => {
      const id = name.toLowerCase();
      return [id, { title: `${name}, ${how}`, url: `${HOME}/${id}`, expanded: false }];
    }),
  ),
};

export default config;
