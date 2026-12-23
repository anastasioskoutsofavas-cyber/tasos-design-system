// Bundles the plugin into the one file Figma runs, in a JavaScript it understands.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("."),
  publicDir: false,
  build: { target: "es2017", outDir: here("./dist"), emptyOutDir: true, minify: false, lib: { entry: here("./src/main.ts"), formats: ["iife"], name: "plugin", fileName: () => "code.js" } },
});
