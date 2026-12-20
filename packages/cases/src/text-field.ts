import type { Case } from "./case.js";

/** A text field: empty, typed in, a field of two to four lines holding three, tabbed to, and on the dark page. */
export const textField: Case[] = [
  { name: "empty", props: {} },
  { name: "typed", props: {}, value: "Ada's notes" },
  { name: "three-lines", props: { multiline: true, lines: [2, 4] }, value: "Ada's notes\nfor the talk\non Friday" },
  { name: "focus", props: {}, state: "focus-visible" },
  { name: "dark", props: {}, value: "Ada's notes", theme: "dark" },
];
