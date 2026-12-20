import type { Case } from "./case.js";

/** A chip: a small box with a name, in each of the four fills, then on the dark page. Its kind is read, not drawn. */
export const chip: Case[] = [
  { name: "step", props: { kind: "Agent", fill: "step" }, text: "Drafts the reply" },
  { name: "person", props: { kind: "Person", fill: "person" }, text: "Reads the draft" },
  { name: "focus", props: { kind: "Check", fill: "focus" }, text: "Checks the facts" },
  { name: "outcome", props: { kind: "Outcome", fill: "outcome" }, text: "The reply" },
  { name: "dark", props: { kind: "Agent" }, text: "Drafts the reply", theme: "dark" },
];
