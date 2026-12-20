import type { Case, Item } from "./case.js";

const three: Item[] = [
  { name: "Reads the note", kind: "Agent" },
  { name: "Checks the facts", kind: "Check", fill: "focus" },
  { name: "Files it", kind: "Tool" },
];

const six: Item[] = [
  { name: "Asks", kind: "Person", fill: "person" },
  { name: "Reads", kind: "Agent" },
  { name: "Drafts", kind: "Agent" },
  { name: "Checks", kind: "Check", fill: "focus" },
  { name: "Sends", kind: "Tool" },
  { name: "The reply", kind: "Outcome", fill: "outcome" },
];

/**
 * A flow: three small boxes joined by arrows, then joined by the dashed line of a record, then six steps in a frame
 * 320px wide, where the row wraps and each later row starts with its arrow.
 */
export const flow: Case[] = [
  { name: "flow", props: { steps: three } },
  { name: "logged", props: { steps: three, join: "logged" } },
  { name: "wraps", props: { steps: six } },
];
