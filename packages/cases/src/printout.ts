import type { PrintoutSpec } from "@tasos/behaviour";
import type { Case, Prop } from "./case.js";

/** A page, as a case's prop: plain data all the way down. */
const spec = (s: PrintoutSpec) => ({ spec: s as unknown as Prop });

const plain: PrintoutSpec = {
  page: "/notes/",
  title: "The notes",
  sub: ["A line a day, kept in one place."],
  body: [
    { p: ["Each note is one file. The newest is at the top, and a note that is never read again is let go after a year."] },
    { h: "How they are kept" },
    { p: ["In ", { strong: "one folder" }, ", with ", { code: "ls -t" }, " to see the newest first ", { muted: "(as they come)" }, "."] },
    { p: ["Marked ", { glyph: "done" }, " when done, in ", { ansi: "green" }, "."] },
    { h3: "Names" },
    { p: ["The day, then a word or two."] },
    { p: ["Never a number."], tight: true },
  ],
};

const lists: PrintoutSpec = {
  page: "/lists/",
  title: "The lists",
  sub: ["Three ways to put things in order."],
  body: [
    { ul: [["A dash before each, and a long line that goes on for long enough to wrap hangs under its own first word"], ["A second"]] },
    { ol: [["Numbered, with the number in the grey, and a long line that wraps hangs under its own first word too"], ["A second"]] },
    { h3: "A day in it" },
    { ul: [["Close to the line before it"], ["And in a colour of its own"]], kind: "product", tight: true },
    { dl: [["Kept", "in one folder"], ["Read", "every morning, before anything else is opened, and again at the end of the day"]] },
  ],
};

/**
 * A page printed as terminal text: words and headings, its lists and terms, its links (a page here, one out, one of
 * its own, a file), names that print another page, one that wears its kind's colour, and the dark page.
 */
export const printout: Case[] = [
  { name: "plain", props: spec(plain) },
  { name: "lists", props: spec(lists) },
  {
    name: "links",
    props: spec({
      page: "/garden/",
      title: "The garden plan",
      sub: ["Beds, paths and water, on one sheet."],
      body: [
        { p: ["Drawn rather than written: see ", { link: "the plan, on its page", href: "/garden/#plan" }, "."] },
        {
          links: [
            { label: "The full page", href: "/garden/" },
            { label: "The seed list", href: "https://example.com/seeds/" },
            { label: "The model on its own", href: "/garden/model/", newTab: true },
            { label: "The plan (PDF)", href: "/garden-plan.pdf", download: true },
          ],
        },
      ],
    }),
  },
  {
    name: "picks",
    props: spec({
      page: "/plans/",
      title: "The plans",
      sub: ["Two plans: pick a name to read it here."],
      body: [
        {
          ol: [
            [{ show: "/garden/", label: "The garden" }, " ", { type: "website" }, " ", { muted: "beds, paths" }],
            [{ show: "/shed/", label: "The shed" }, " ", { type: "product" }, " ", { muted: "timber" }],
          ],
        },
      ],
    }),
  },
  { name: "kind", props: spec({ ...lists, kind: "website", sub: [{ type: "website" }, " ", { muted: "· the garden club" }] }) },
  { name: "dark", props: spec({ ...lists, kind: "website" }), theme: "dark" },
];
