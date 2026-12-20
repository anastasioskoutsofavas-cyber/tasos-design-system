import type { Case } from "./case.js";

const props = { href: "#notes" };
const text = "Read the notes";

/** A link: at rest, under the pointer, from the keyboard, and on the dark page at rest and from the keyboard. */
export const link: Case[] = [
  { name: "plain", props, text },
  { name: "hover", props, text, state: "hover" },
  { name: "focus", props, text, state: "focus-visible" },
  { name: "dark", props, text, theme: "dark" },
  { name: "dark-focus", props, text, state: "focus-visible", theme: "dark" },
];
