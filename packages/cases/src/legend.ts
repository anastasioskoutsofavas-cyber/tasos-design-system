import type { Case, Item } from "./case.js";

const all: Item[] = [
  { mark: "step", text: "A step" },
  { mark: "person", text: "A person" },
  { mark: "focus", text: "The check" },
  { mark: "outcome", text: "What it makes" },
  { mark: "tag", tag: "Tool", text: "Where it happens" },
  { mark: "flow", text: "The flow" },
  { mark: "logged", text: "Logged" },
  { mark: "both", text: "Both ways" },
];

/** A key: every mark it draws, each with its words, then on the dark page. */
export const legend: Case[] = [
  { name: "all", props: { items: all } },
  { name: "dark", props: { items: all }, theme: "dark" },
];
