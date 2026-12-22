// The compiled versions' twin pages: /vue/, /svelte/ and /angular/, each drawing any case with its built package. They
// are built and then served, as an app ships.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at("."),
  plugins: [vue(), svelte({ configFile: false })],
  preview: { port: 4405, strictPort: true },
  build: {
    target: "es2022",
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: ["vue", "svelte", "angular"].map((framework) => at(`${framework}/index.html`)) },
  },
  logLevel: "warn",
});
