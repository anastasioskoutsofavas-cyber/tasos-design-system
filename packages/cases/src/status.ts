import type { Case } from "./case.js";

/**
 * A status: still, with a note, in a tone, spinning, and spinning with a note on the dark page. The twin pages are
 * drawn under reduced motion, so a spinning status holds its star still there, as a visitor's would.
 */
export const status: Case[] = [
  { name: "still", props: {}, text: "Building…" },
  { name: "noted", props: {}, text: "Building…", slots: { note: "esc to stop" } },
  { name: "toned", props: { tone: "cyan" }, text: "Deploying…" },
  { name: "spin", props: { spin: true }, text: "Thinking…" },
  { name: "dark", props: { spin: true }, text: "Thinking…", slots: { note: "esc to stop" }, theme: "dark" },
];
