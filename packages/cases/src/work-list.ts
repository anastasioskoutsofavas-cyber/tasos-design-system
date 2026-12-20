import type { Case, Prop } from "./case.js";

/** A made-up site's work: the second piece of two kinds, the third with nothing said of what was done. */
const rows: readonly Prop[] = [
  { key: "notes", name: "notes.example", href: "#notes", symbol: "Nt", types: ["website"], did: "Notes and drafts" },
  {
    key: "garden",
    name: "garden",
    href: "#garden",
    symbol: "Gd",
    types: ["product", "branding"],
    did: "A garden's plan, season by season",
  },
  { key: "ledger", name: "ledger", href: "#ledger", symbol: "Lg", types: ["design-system"] },
];
/** Five pieces, enough to fill a row of cards and start the next. */
const five: readonly Prop[] = [
  ...rows,
  { key: "atlas", name: "atlas", href: "#atlas", symbol: "At", types: ["ai-pipeline"], did: "Maps, read aloud" },
  { key: "kiln", name: "kiln.example", href: "#kiln", symbol: "Kn", types: ["product"], did: "A potter's firings" },
];
const cards = { "data-work-view": "cards" };

/**
 * A work list: as rows; as cards, in a page showing cards; numbered from 7, as a list that goes on from another; and
 * as rows and as cards on the dark page.
 */
export const workList: Case[] = [
  { name: "rows", props: { items: rows } },
  { name: "cards", props: { items: five }, around: cards },
  { name: "start", props: { items: rows, start: 7 } },
  { name: "rows-dark", props: { items: rows }, theme: "dark" },
  { name: "cards-dark", props: { items: five }, around: cards, theme: "dark" },
];
