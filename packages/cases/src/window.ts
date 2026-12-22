import type { Case } from "./case.js";

/** A window is fixed to the screen: drawn in a frame that stands for it, 700 by 440px, so it stays in its picture. */
const screen = { "data-screen": "" };
const notes = "The drafts are in one folder, a file each. The newest is at the top, and each one says when it was last read.";

/**
 * A window: open in the left corner, with something in the bar's far corner in the right one, folded up under its
 * bar, filling the screen, closed into its tab, with a title too long for its bar, small, and on the dark page.
 */
export const window: Case[] = [
  { name: "open", props: { title: "~/notes — zsh", tabTitle: "Notes" }, text: notes, around: screen },
  {
    name: "right",
    props: { title: "~/notes — zsh", tabTitle: "Notes", corner: "right" },
    text: notes,
    slots: { end: [{ text: "Help", href: "#help" }] },
    around: screen,
  },
  { name: "folded", props: { title: "~/notes — zsh", tabTitle: "Notes", mode: "folded" }, text: notes, around: screen },
  { name: "zoomed", props: { title: "~/notes — zsh", tabTitle: "Notes", mode: "zoomed" }, text: notes, around: screen },
  { name: "closed", props: { title: "~/notes — zsh", tabTitle: "Notes", mode: "closed" }, text: notes, around: screen },
  {
    name: "closed-icon",
    props: { title: "~/notes — zsh", tabTitle: "Notes", mode: "closed" },
    slots: { tab: "N" },
    text: notes,
    around: screen,
  },
  {
    name: "small",
    props: {
      title: "~/notes/drafts/a-folder-with-an-unusually-long-name/and-another-inside-it — zsh",
      tabTitle: "Notes",
      size: { cols: 32, rows: 8 },
    },
    text: notes,
    around: screen,
  },
  { name: "dark", props: { title: "~/notes — zsh", tabTitle: "Notes" }, text: notes, theme: "dark", around: screen },
];
