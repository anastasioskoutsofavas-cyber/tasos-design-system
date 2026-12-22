// Writes a compiled framework's stories, one file per part and one story per case, before its Storybook is built:
// Storybook reads the names from files, and git keeps none of these. Usage: node stories.mjs <vue|svelte|angular>
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compiled, pascal } from "../../packages/mitosis/parts.mjs";

const react = new URL("../react/stories/", import.meta.url);

/** A part's story file, from React's: the same title, the same stories, in the same order. */
export function storyFile(name) {
  const source = readFileSync(new URL(`${name}.stories.tsx`, react), "utf8");
  const title = source.match(/title: "([^"]+)"/)[1];
  const stories = [...source.matchAll(/^export const \w+ = story\("[a-z-]+", "[a-z0-9-]+"\);$/gm)].map(([line]) => line);
  return [
    `// ${name}: every case, compiled. Written by stories.mjs from React's stories.`,
    `import { part, story } from "../case.js";`,
    "",
    `export default { title: "${title}", ...part("${name}") };`,
    "",
    ...stories,
    "",
  ].join("\n");
}

const drawn = new Set(compiled.map(pascal));

/** The parts Mitosis compiles that React has stories for. A part built by hand only has none here. */
export const names = readdirSync(react)
  .filter((f) => f.endsWith(".stories.tsx"))
  .map((f) => f.replace(".stories.tsx", ""))
  .filter((name) => drawn.has(name));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const framework = process.argv[2];
  if (!["vue", "svelte", "angular"].includes(framework)) throw new Error("usage: stories.mjs <vue|svelte|angular>");
  const to = new URL(`../${framework}/stories/`, import.meta.url);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const name of names) writeFileSync(new URL(`${name}.stories.ts`, to), storyFile(name));
}
