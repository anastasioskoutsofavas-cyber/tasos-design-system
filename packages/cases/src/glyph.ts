import type { Case } from "./case.js";

/** Each of the terminal's glyphs, and one on the dark page. */
export const glyph: Case[] = [
  { name: "message", props: { kind: "message" } },
  { name: "status", props: { kind: "status" } },
  { name: "prompt", props: { kind: "prompt" } },
  { name: "result", props: { kind: "result" } },
  { name: "done", props: { kind: "done" } },
  { name: "fail", props: { kind: "fail" } },
  { name: "message-dark", props: { kind: "message" }, theme: "dark" },
];
