// Serves the browser tests' pages from the package's folder, so they import the source as it is.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  server: { port: 4400, strictPort: true },
  logLevel: "warn",
});
