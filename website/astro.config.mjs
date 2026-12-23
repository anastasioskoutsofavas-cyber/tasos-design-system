// The design system's website: static files, served from a folder of the portfolio's domain (address.ts).
import angular from "@analogjs/astro-angular";
import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import vue from "@astrojs/vue";
import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";
import { BASE, ORIGIN } from "./address.ts";
import examples from "./scripts/examples.mjs";

export default defineConfig({
  site: ORIGIN,
  base: BASE,
  output: "static",
  trailingSlash: "always",
  // Angular starts each example afresh rather than taking over what the server drew: its way of taking over listens on the
  // whole page, and several examples on one page fought over each click.
  integrations: [examples(), react(), vue(), svelte(), angular({ useAngularHydration: false, vite: { tsconfig: fileURLToPath(new URL("tsconfig.angular.json", import.meta.url)) } })],
});
