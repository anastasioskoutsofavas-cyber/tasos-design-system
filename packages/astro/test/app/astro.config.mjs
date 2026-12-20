// The twin test's Astro app (test/twins): every case drawn by the built package, as a consumer would.
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  devToolbar: { enabled: false },
});
