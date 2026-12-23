// Writes the pages GitHub serves at the website's first address into redirects/, one for each page of the built
// website (website/dist): node scripts/redirects.mjs
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, ORIGIN } from "../website/address.ts";
import { redirects } from "./redirects-lib.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "website/dist");
const out = join(root, "redirects");
const pages = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith(".html"))
  .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join("/"));
if (pages.length < 100) throw new Error(`Only ${pages.length} pages in website/dist: build the website first.`);

rmSync(out, { recursive: true, force: true });
for (const [path, html] of Object.entries(redirects(pages, ORIGIN + BASE, "/tasos-design-system/"))) {
  mkdirSync(dirname(join(out, path)), { recursive: true });
  writeFileSync(join(out, path), html);
}
console.log(`${pages.length} pages send on to ${ORIGIN}${BASE}`);
