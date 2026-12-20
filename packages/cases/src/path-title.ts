import type { Case } from "./case.js";

/**
 * A path title: a folder and the shell in it, a path too long for a narrow bar (it gives way, and the shell after it
 * stays whole), and the title on the dark page. How far you've read is a page's, so the browser tests draw it on
 * pages of their own.
 */
export const pathTitle: Case[] = [
  { name: "zsh", props: { path: "~/notes" } },
  { name: "long", props: { path: "~/notes/drafts/a-folder-with-a-long-name/and-another-inside-it" } },
  { name: "dark", props: { path: "~/notes" }, theme: "dark" },
];
