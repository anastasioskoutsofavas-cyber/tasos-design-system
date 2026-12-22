// Storybook compiles the Vue package, which ships .vue source, as an app does.
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [vue()] });
