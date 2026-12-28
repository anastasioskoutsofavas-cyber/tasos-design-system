// What is this project's own in drawing its design system in Figma: where its tokens and its examples are, how its dark
// theme is turned on, and what its parts are made of. Nostos' skill and plugin know none of it. Run: npm run kit
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tokens } from "@tasos/tokens";
import { BASE, ORIGIN } from "../website/address.ts";
import { examples, parts } from "./parts.mjs";
import { ownTokens } from "./tokens.mjs";

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

/** @type {import("../.claude/skills/figma-design-system/scripts/generate.mjs").Settings} */
export default {
  project: "tasos-design-system",
  version: JSON.parse(readFileSync(here("../packages/tokens/package.json"), "utf8")).version,
  folder: here(".."),
  source: ["packages"],
  tokens: () => ownTokens(tokens),
  storybook: here("../website/public/storybook/react"),
  build: "npm run build",
  link: `${ORIGIN}${BASE}storybook/react/`,
  dark: { attribute: "data-theme", on: "dark", off: "light" },
  ground: { paper: "color/paper", ink: "color/ink" },
  parts,
  examples,
  out: here("./kit"),
};
