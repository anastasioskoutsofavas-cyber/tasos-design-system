// The design system's website: static files, served by GitHub Pages under the repository's name.
import angular from "@analogjs/astro-angular";
import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import vue from "@astrojs/vue";
import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";
import examples from "./scripts/examples.mjs";

export default defineConfig({
  site: "https://anastasioskoutsofavas-cyber.github.io",
  base: "/tasos-design-system/",
  output: "static",
  trailingSlash: "always",
  integrations: [examples(), react(), vue(), svelte(), angular({ vite: { tsconfig: fileURLToPath(new URL("tsconfig.angular.json", import.meta.url)) } })],
});
