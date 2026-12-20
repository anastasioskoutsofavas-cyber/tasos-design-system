import type { Case } from "./case.js";

/** The command a page's last lines start with, and the status line after it, as a made-up site's footer has them. */
const command = { command: ["git clone ", { text: "code.example/notes", href: "#code" }], comment: " # the code" };
const status = ["© 2026 A. Writer · ", { text: "Profile", href: "#profile" }, " · ", { text: "Notes", href: "#notes" }];

/**
 * A footer: its command and status line; the status line alone, for a site with no public code; room kept under its
 * last line for a window resting over the page's end (its frame sets --footer-room: 120px); and on the dark page.
 */
export const footer: Case[] = [
  { name: "full", props: {}, slots: command, text: status },
  { name: "status-only", props: {}, text: status },
  { name: "room", props: {}, slots: command, text: status, around: { "data-footer-room": "" } },
  { name: "full-dark", props: {}, slots: command, text: status, theme: "dark" },
];
