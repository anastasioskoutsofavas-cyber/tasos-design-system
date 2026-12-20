import type { Case } from "./case.js";

/**
 * An input box: empty, typed into, one line tall, empty with a suggestion over it, and typed into on the dark page.
 * The field is the system's own text field, two lines that grow to four unless the case says one.
 */
export const inputBox: Case[] = [
  { name: "empty", props: {}, text: [{ field: "lines" }] },
  { name: "typed", props: {}, text: [{ field: "lines" }], value: "How was the booking engine tested?" },
  { name: "one-line", props: {}, text: [{ field: "line" }], value: "Ada Lovelace" },
  { name: "suggestion", props: {}, text: [{ field: "lines" }], slots: { suggestion: "Try: what did you build last?" } },
  { name: "dark", props: {}, text: [{ field: "lines" }], value: "How was the booking engine tested?", theme: "dark" },
];
