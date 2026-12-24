import { svelte } from "@sveltejs/vite-plugin-svelte";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

// The repository's own tests (the packages run theirs): the twin tests' unit checks, what the website reads from the
// code, the Figma skill and its plugin, and the compiled parts drawn on a server, for which the Vue and Svelte packages, which ship source, are compiled
// here as an app compiles them.
export default defineConfig({
  plugins: [vue(), svelte({ configFile: false })],
  test: { include: ["test/**/*.test.ts", "website/test/**/*.test.ts", "skills/**/*.test.ts", "figma/**/*.test.ts"], server: { deps: { inline: [/@tasos\/(vue|svelte|angular)/] } } },
});
