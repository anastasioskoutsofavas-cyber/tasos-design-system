// Builds the Vue or the Svelte package: its components ship as they were compiled, as source, which the app's own
// build compiles, with an index for the bundler and the same index for types. Usage: node pack.mjs <vue|svelte>
import { copyFileSync, cpSync, renameSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const framework = process.argv[2];
if (framework !== "vue" && framework !== "svelte") throw new Error("usage: pack.mjs <vue|svelte>");
const at = (path) => fileURLToPath(new URL(`../${framework}/${path}`, import.meta.url));
rmSync(at("dist"), { recursive: true, force: true });
cpSync(at("src"), at("dist"), { recursive: true });
renameSync(at("dist/index.ts"), at("dist/index.js"));
copyFileSync(at("dist/index.js"), at("dist/index.d.ts"));
