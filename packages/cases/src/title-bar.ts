import type { Case } from "./case.js";

/**
 * A title bar: a window's title, a drawing's title as a heading, a title too long for any bar (it gives way), words
 * and a link after the title, and the title on the dark page.
 */
export const titleBar: Case[] = [
  { name: "plain", props: {}, text: "~/notes — zsh" },
  { name: "heading", props: { as: "h3" }, text: "How a draft is kept" },
  {
    name: "long",
    props: {},
    text: "~/notes/drafts/a-folder-with-an-unusually-long-name/and-another-inside-it/until-the-bar-runs-out-of-room — zsh",
  },
  {
    name: "end",
    props: {},
    text: "~/notes — zsh",
    slots: { end: ["Drafts ", { text: "Notes", href: "#notes" }] },
  },
  { name: "dark", props: {}, text: "~/notes — zsh", theme: "dark" },
];
