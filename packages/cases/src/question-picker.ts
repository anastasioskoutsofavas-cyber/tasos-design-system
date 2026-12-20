import type { Case, Item } from "./case.js";

/**
 * A question picker: three options; the second picked; an own-words option, empty and typed into; no hint; the first
 * option tabbed to; and on the dark page. The question is a slot, as the Terminal's questions are words and links.
 */
const options: readonly Item[] = [
  { value: "type", label: "Type on small screens" },
  { value: "tests", label: "Testing a design system" },
  { value: "colour", label: "Colour in the terminal" },
];
const question = { question: "Which talk should we book?" };
const other = { label: "Something else", name: "talk-own", field: "The talk you would like" };

export const questionPicker: Case[] = [
  { name: "plain", props: { name: "talk", options }, slots: question },
  { name: "picked", props: { name: "talk", options }, slots: question, value: "tests" },
  { name: "other", props: { name: "talk", options, other }, slots: question },
  {
    name: "other-typed",
    props: { name: "talk", options, other: { ...other, words: "Grids that hold" } },
    slots: question,
    value: "other",
  },
  { name: "no-hint", props: { name: "talk", options, hint: false }, slots: question },
  { name: "focus", props: { name: "talk", options }, slots: question, state: "focus-visible" },
  { name: "dark", props: { name: "talk", options, other }, slots: question, value: "tests", theme: "dark" },
];
