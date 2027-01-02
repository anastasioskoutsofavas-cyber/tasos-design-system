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
const left: Record<string, number> = { website: 7, product: 5, award: 2, design: 9, development: 6, figma: 3 };
/** The same words, each with how many of the twelve it leaves. */
const counted = lines.map((line) => line.map((word) => ({ ...word, count: left[word.value]! })));

/**
 * A filter: with nothing chosen; with a type chosen, then a word that has no type; with something at the other end of its
 * line; in a phone's column, where one line stands for the words; with nothing chosen on the dark page; and where each
 * word knows how many pieces it leaves, in its lines and in a phone's one line.
 */
export const filter: Case[] = [
  { name: "all", props: { lines } },
  { name: "type", props: { lines, value: "product" } },
  { name: "word", props: { lines, value: "figma" } },
  { name: "end", props: { lines }, text: "Twelve pieces" },
  { name: "narrow", props: { lines, value: "product" }, text: "Twelve pieces", around: { "data-column": "" } },
  { name: "dark", props: { lines }, theme: "dark" },
  { name: "counted", props: { lines: counted, count: 12, value: "product" }, text: "Twelve pieces" },
  { name: "counted-narrow", props: { lines: counted, count: 12 }, text: "Twelve pieces", around: { "data-column": "" } },
];
