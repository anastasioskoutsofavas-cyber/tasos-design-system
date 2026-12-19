// The design system's website: static files, served by GitHub Pages under the repository's name.
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://anastasioskoutsofavas-cyber.github.io",
  base: "/tasos-design-system/",
  output: "static",
  trailingSlash: "always",
});
