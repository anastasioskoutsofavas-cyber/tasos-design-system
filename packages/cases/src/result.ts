import type { Case } from "./case.js";

const text = "Three pages printed below.";

/** A result under a message: words, a link, and on the dark page. */
export const result: Case[] = [
  { name: "plain", props: {}, text },
  { name: "link", props: {}, text: ["Read the case study: ", { text: "The booking engine", href: "#notes" }] },
  { name: "dark", props: {}, text, theme: "dark" },
];
