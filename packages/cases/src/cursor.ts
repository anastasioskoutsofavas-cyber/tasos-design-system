import type { Case } from "./case.js";

/** The command line's cursor: blinking (still in a screenshot), held still, and on the dark page. */
export const cursor: Case[] = [
  { name: "blinking", props: {} },
  { name: "still", props: { blink: false } },
  { name: "dark", props: {}, theme: "dark" },
];
