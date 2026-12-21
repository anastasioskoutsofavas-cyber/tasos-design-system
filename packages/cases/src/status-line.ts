import type { Case, Item } from "./case.js";

/**
 * A status line: four items, three of them toned; one that links, out to another site; one that acts; the four on the
 * dark page.
 */
const items: readonly Item[] = [
  { text: "drafts kept", tone: "yellow" },
  { text: "~/notes", tone: "cyan" },
  { text: "all checks passed", tone: "green" },
  { text: "? for help" },
];

export const statusLine: Case[] = [
  { name: "plain", props: { label: "Status", items } },
  {
    name: "link",
    props: {
      label: "Status",
      items: [
        { text: "~/notes", tone: "cyan" },
        { text: "the source", href: "https://example.com/source", external: true },
      ],
    },
  },
  {
    name: "action",
    props: {
      label: "Status",
      items: [
        { text: "~/notes", tone: "cyan" },
        { text: "? to write to me", action: "write" },
      ],
    },
  },
  { name: "dark", props: { label: "Status", items }, theme: "dark" },
];
