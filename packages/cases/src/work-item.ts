import type { Case } from "./case.js";

const item = { number: 1, symbol: "Nt", href: "#notes", types: ["product", "website"] };
const cards = { "data-work-view": "cards" };

/**
 * A work item: a row, a row whose words run to two lines, the same item as a card (in a page showing cards), a card
 * holding a long unbroken name at a phone's column width, and a row and a card on the dark page.
 */
export const workItem: Case[] = [
  { name: "row", props: item, text: "notes.example", slots: { did: "Notes, drafts and a reading list" } },
  {
    name: "row-long",
    props: item,
    text: "notes.example",
    slots: { did: "Notes, drafts, a reading list and a calendar of what to read next" },
  },
  { name: "card", props: item, text: "notes.example", slots: { did: "Notes, drafts and a reading list" }, around: cards },
  {
    name: "card-long-name",
    props: { ...item, symbol: "Ab" },
    text: "abcdefghijklmnopqrstuvwxyzab",
    slots: { did: "Notes" },
    around: cards,
  },
  { name: "row-dark", props: item, text: "notes.example", slots: { did: "Notes, drafts and a reading list" }, theme: "dark" },
  {
    name: "card-dark",
    props: item,
    text: "notes.example",
    slots: { did: "Notes, drafts and a reading list" },
    around: cards,
    theme: "dark",
  },
];
