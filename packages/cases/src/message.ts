import type { Case } from "./case.js";

const text = "Built the booking engine, then its tests.";
// Long enough to wrap in the frame: its second line hangs under the first word, not under the dot, link and all.
const long = [
  "A long answer wraps, and every line after the first starts where the first word did, so the dot stands alone in ",
  "its column. The words keep to the one size and the one colour, and a link inside the answer, like ",
  { text: "the notes on the build", href: "#notes" },
  ", wraps along with them.",
] as const;

/** A message: plain, in a tone, wrapping with a link inside, and on the dark page. */
export const message: Case[] = [
  { name: "plain", props: {}, text },
  { name: "toned", props: { tone: "green" }, text: "All 140 checks passed." },
  { name: "wraps", props: {}, text: long },
  { name: "dark", props: {}, text, theme: "dark" },
];
