import type { Case, Prop } from "./case.js";

const own = "own work";
const studio = "studio";

/** A made-up site's work in two groups: the first piece the largest, two more larger than a square. */
const pieces: readonly Prop[] = [
  { key: "garden", name: "garden", href: "#garden", symbol: "Gd", types: ["product", "branding"], did: "A garden's plan", size: [2, 4], group: own },
  { key: "atlas", name: "atlas", href: "#atlas", symbol: "At", types: ["ai-pipeline"], did: "Maps, read aloud", size: [2, 3], group: own },
  { key: "notes", name: "notes.example", href: "#notes", symbol: "Nt", types: ["website"], did: "Notes and drafts", group: own },
  { key: "kiln", name: "kiln.example", href: "#kiln", symbol: "Kn", types: ["product", "award"], did: "A potter's firings", size: [2, 2], group: studio },
  { key: "ledger", name: "ledger", href: "#ledger", symbol: "Lg", types: ["design-system"], group: studio },
  { key: "shed", name: "shed", href: "#shed", symbol: "Sh", types: ["website"], did: "Tools, and where they hang", group: studio },
  { key: "tide", name: "tide", href: "#tide", symbol: "Td", types: ["website"], group: studio },
  { key: "press", name: "press", href: "#press", symbol: "Pr", types: ["branding"], did: "Type, set by hand", group: studio },
  { key: "orchard", name: "orchard.example", href: "#orchard", symbol: "Or", types: ["website", "branding"], group: studio },
];
/** What is left of it when a page shows its websites, each with the number it has among them all. */
const some: readonly Prop[] = [
  { key: "notes", name: "notes.example", href: "#notes", symbol: "Nt", types: ["website"], did: "Notes and drafts", number: 3, group: own },
  { key: "shed", name: "shed", href: "#shed", symbol: "Sh", types: ["website"], did: "Tools, and where they hang", number: 6, group: studio },
  { key: "tide", name: "tide", href: "#tide", symbol: "Td", types: ["website"], number: 7, group: studio },
  { key: "orchard", name: "orchard.example", href: "#orchard", symbol: "Or", types: ["website", "branding"], number: 9, group: studio },
];
const cards = { "data-work-view": "cards" };

/** A work table: as rows in its two groups; as cards, in a page showing cards; narrowed, as both; and as cards on the dark page. */
export const workTable: Case[] = [
  { name: "rows", props: { items: pieces } },
  { name: "cards", props: { items: pieces }, around: cards },
  { name: "rows-narrowed", props: { items: some } },
  { name: "cards-narrowed", props: { items: some }, around: cards },
  { name: "cards-dark", props: { items: pieces }, around: cards, theme: "dark" },
];
