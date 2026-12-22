// Storybook compiles the Svelte package, which ships .svelte source, as an app does.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [svelte({ configFile: false })] });
