// Writes src/site.json: the parts the live site imports, and the version of it they were read from. The site is another
// repository, so its list is kept here and written again when the site takes up a release.
// Usage: node website/scripts/site-parts.mjs <the site's folder> "deploy 83"
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , site, version] = process.argv;
if (!site || !/^deploy \d+$/.test(version ?? "")) throw new Error('Usage: node website/scripts/site-parts.mjs <the site\'s folder> "deploy 83"');
const src = join(site, "src");
const names = new Set(
  readdirSync(src, { recursive: true })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) => [...readFileSync(join(src, f), "utf8").matchAll(/import\s*\{([^}]*)\}\s*from "@tasos\/react"/g)])
    .flatMap(([, list]) => list.split(",").map((x) => x.trim().split(" as ")[0])),
);
// A part's name here is its component's in kebab-case: StatusLine is status-line.
const parts = readdirSync(new URL("../../packages/astro/src", import.meta.url))
  .filter((f) => f.endsWith(".astro") && names.has(f.replace(".astro", "")))
  .map((f) => f.replace(".astro", "").replace(/(?<!^)[A-Z]/g, (c) => `-${c}`).toLowerCase());
writeFileSync(new URL("../src/site.json", import.meta.url), `${JSON.stringify({ version, parts }, null, 2)}\n`);
console.log(`${parts.length} parts: ${parts.join(", ")}`);
