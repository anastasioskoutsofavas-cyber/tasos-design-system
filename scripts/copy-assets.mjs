// Copies a package's files of one kind from its source to its build, as they are: the CSS Modules beside React's
// compiled components, and the Astro components themselves, which Astro compiles in the site that uses them. Files
// of that kind already in the build are removed first, so one deleted from the source doesn't ship.
// Usage: node copy-assets.mjs <from> <to> <extension>
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const [from, to, ext] = process.argv.slice(2);
if (!from || !to || !ext) throw new Error("usage: copy-assets.mjs <from> <to> <extension>");
mkdirSync(to, { recursive: true });
const files = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext));
for (const f of files(to)) rmSync(join(to, f));
for (const f of files(from)) {
  mkdirSync(join(to, dirname(f)), { recursive: true });
  copyFileSync(join(from, f), join(to, f));
}
