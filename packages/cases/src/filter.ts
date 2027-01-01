import type { Case } from "./case.js";

const types = [
  { value: "website", label: "website", type: "website" },
  { value: "product", label: "product", type: "product" },
  { value: "award", label: "award", type: "award" },
] as const;
const tools = [
  { value: "design", label: "design" },
  { value: "development", label: "development" },
  { value: "figma", label: "Figma" },
];
const lines = [types, tools];

/**
 * A filter: with nothing chosen; with a type chosen, then a word that has no type; with something at the other end of its
 * line; in a phone's column, where one line stands for the words; and with nothing chosen on the dark page.
 */
export const filter: Case[] = [
  { name: "all", props: { lines } },
  { name: "type", props: { lines, value: "product" } },
  { name: "word", props: { lines, value: "figma" } },
  { name: "end", props: { lines }, text: "Twelve pieces" },
  { name: "narrow", props: { lines, value: "product" }, text: "Twelve pieces", around: { "data-column": "" } },
  { name: "dark", props: { lines }, theme: "dark" },
];
