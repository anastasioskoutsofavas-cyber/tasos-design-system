import type { Case } from "./case.js";

/** A made-up site's four sections, as its bar names them. */
const items = [
  { key: "home", href: "#home", label: "notes:" },
  { key: "work", href: "#work", label: "Work" },
  { key: "about", href: "#about", label: "About" },
  { key: "index", href: "#index", label: "Index" },
];

/**
 * A site's top bar: on its home page; on a page inside a section (a project inside Work), which marks that section;
 * on a page in no section, which marks none; and on the dark page.
 */
export const nav: Case[] = [
  { name: "home", props: { items, current: "home", path: "~" } },
  { name: "inside", props: { items, current: "work", inside: true, path: "~/work/garden" } },
  { name: "nothing-current", props: { items, path: "~/lost" } },
  { name: "home-dark", props: { items, current: "home", path: "~" }, theme: "dark" },
];
