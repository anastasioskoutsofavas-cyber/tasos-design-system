// Serves the twin test's React page (test/twins): every case drawn by the built package, as a consumer would.
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  server: { port: 4402, strictPort: true },
  logLevel: "warn",
});
