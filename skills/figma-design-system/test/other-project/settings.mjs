// Fern's settings: what a person using the skill in a project of their own ends up with.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cssTokens } from "../../scripts/css-tokens.mjs";

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));
const Theme = ["Light", "Dark"];

/** @type {import("../../scripts/generate.mjs").Settings} */
export default {
  project: "fern",
  version: "0.3.0",
  folder: here("."),
  source: ["src"],
  tokens: () => cssTokens(readFileSync(here("./src/tokens.css"), "utf8"), { dark: '[data-mode="night"]' }),
  storybook: "http://127.0.0.1:6116/",
  dark: { attribute: "data-mode", on: "night" },
  ground: { paper: "page", ink: "copy" },
  parts: [
    {
      key: "button",
      name: "Button",
      level: "Atoms",
      about: "Does something. Large is for the one thing a page is for.",
      looks: { Theme, Size: ["Small", "Large"] },
      story: (look) => `forms-button--${look.Size.toLowerCase()}`,
      root: ".fern-button",
      props: [{ name: "Label", kind: "TEXT", default: "Save" }],
      tree: { name: "button", kind: "frame", layers: [{ name: "label", kind: "text", prop: "Label", style: (look) => (look.Size === "Large" ? "Button, large" : "Button") }] },
    },
    {
      key: "card",
      name: "Card",
      level: "Molecules",
      about: "A title, and anything under it.",
      looks: { Theme },
      story: "surfaces-card--with-a-button",
      root: ".fern-card",
      props: [{ name: "Title", kind: "TEXT", default: "Water the ferns" }, { name: "Body", kind: "SLOT", offers: ["button"] }],
      tree: {
        name: "card",
        kind: "frame",
        layers: [
          { name: "title", kind: "text", at: "> .fern-card__title", prop: "Title", style: "Card title" },
          { name: "body", kind: "slot", at: "> .fern-card__body", prop: "Body", layers: [{ name: "button", kind: "copy", of: "button", look: ({ Theme }) => ({ Theme, Size: "Small" }) }] },
        ],
      },
    },
  ],
  out: here("./kit"),
};
