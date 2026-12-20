// The Astro the Storybook renders its stories with: as the site's, except that it leaves the HTML's whitespace alone,
// so a field's lines stay lines.
import { defineConfig } from "astro/config";

export default defineConfig({ compressHTML: false });
