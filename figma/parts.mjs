// What each part drawn in Figma is made of: its looks, its words and slots, and which layers are copies of another part.
// How it looks is measured from its Storybook, so there is no size and no colour here.

/** @typedef {import("../.claude/skills/figma-design-system/scripts/parts.mjs").PartMap} PartMap */
/** @typedef {import("../.claude/skills/figma-design-system/scripts/parts.mjs").MapLayer} MapLayer */
/** @typedef {import("../.claude/skills/figma-design-system/scripts/generate.mjs").ExampleMap} ExampleMap */

const Theme = ["Light", "Dark"];
/** A state is a look of its own in Figma: under the pointer, and reached from the keyboard. */
const State = ["Rest", "Hover", "Focus"];
const states = { Hover: ["hover"], Focus: ["focus-visible"] };
const words = (/** @type {string} */ first) => [{ name: "Words", kind: /** @type {const} */ ("TEXT"), default: first }];

/** The made-up site's sections, as its Nav names them, and which of them you are in. @param {string} [here] @returns {MapLayer[]} */
const links = (here) =>
  ["notes:", "Work", "About", "Index"].map((Words, i) => ({
    name: `${Words.replace(/\W/g, "").toLowerCase()} link`,
    kind: "copy",
    at: `[data-part="nav-link"]:nth-child(${i + 1})`,
    of: "nav-link",
    look: ({ Theme }) => ({ Theme, State: Words === here ? "Here" : "Rest" }),
    set: { Words },
  }));

/** @type {PartMap[]} */
export const parts = [
  {
    key: "link",
    name: "Link",
    level: "Atoms",
    about: "A link in the colour of the text around it. Under the pointer or from the keyboard it takes the action colour and drops its underline; from the keyboard it also shows the ring.",
    looks: { Theme, State },
    states,
    story: "atoms-link--plain",
    root: '[data-part="link"]',
    props: words("Read the notes"),
    tree: { name: "link", kind: "frame", layers: [{ name: "words", kind: "text", prop: "Words", style: "Body" }] },
  },
  {
    key: "lights",
    name: "Lights",
    level: "Atoms",
    about: "A window's three lights, outlined in the muted grey: they close nothing.",
    looks: { Theme },
    story: "atoms-lights--light",
    root: '[data-part="lights"]',
    props: [],
    tree: { name: "lights", kind: "frame", layers: ["close", "minimise", "zoom"].map((name, i) => ({ name, kind: "frame", at: `> i:nth-child(${i + 1})` })) },
  },
  {
    key: "theme-switch",
    name: "Theme switch",
    level: "Atoms",
    about: "Dark mode's switch: a moon, outlined while the page is light and filled while it is dark. In the dark it looks the same under the pointer as at rest.",
    looks: { Theme, State },
    same: [{ State: "Hover" }], // in the dark
    states,
    story: "atoms-theme-switch--light",
    root: '[data-part="theme-switch"]',
    props: [],
    tree: { name: "theme-switch", kind: "frame", layers: [{ name: "moon", kind: "shape", at: "> svg" }] },
  },
  {
    key: "chip",
    name: "Chip",
    level: "Molecules",
    about: "A small box in a diagram with a name only. Its fill says who acts: a step in white, a person in grey, the focus in the blue's line, the outcome in the action colour. Focus is a role here, not the keyboard's. Its kind (Agent, Person, Check) is read by a screen reader and not drawn.",
    looks: { Theme, Fill: ["Step", "Person", "Focus", "Outcome"] },
    story: (look) => `molecules-chip--${look.Fill.toLowerCase()}`,
    root: '[data-part="chip"]',
    props: words("Drafts the reply"),
    tree: { name: "chip", kind: "frame", layers: [{ name: "words", kind: "text", prop: "Words", style: "Chip" }] },
  },
  {
    key: "path-title",
    name: "Path title",
    level: "Molecules",
    about: "A window's title as a terminal gives it: the path, then what runs there. It takes the colour and size of its place; here it looks as it does in a title bar. On a narrow bar the path gives way, cut short; what runs after it shows whole.",
    looks: { Theme },
    story: "organisms-nav--inside",
    root: '[data-part="path-title"]',
    props: [{ name: "Path", kind: "TEXT", default: "~/notes" }, { name: "Status", kind: "TEXT", default: " — zsh" }],
    tree: {
      name: "path-title",
      kind: "frame",
      layers: [
        { name: "path", kind: "text", at: '> [data-part="path-title-path"]', prop: "Path", style: "Bar title" },
        { name: "status", kind: "text", at: '> [data-part="path-title-status"]', prop: "Status", style: "Bar title" },
      ],
    },
  },
  {
    key: "title-text",
    name: "Title text",
    level: "Molecules",
    about: "Plain words for the middle of a Title bar, which takes anything. Part of Title bar: in the code they are the title's own words.",
    looks: { Theme },
    story: "molecules-titlebar--plain",
    root: '[data-part="title-bar-title"]',
    props: words("~/notes — zsh"),
    tree: { name: "title-text", kind: "frame", bare: true, layers: [{ name: "words", kind: "text", prop: "Words", style: "Bar title" }] },
  },
  {
    key: "title-bar",
    name: "Title bar",
    level: "Molecules",
    about: "A window's title bar: the three lights, then the title in the middle of the bar, in the grey. The title keeps clear of the bar's ends. What follows it sits in the bar's row after the lights.",
    looks: { Theme },
    story: "molecules-titlebar--plain",
    root: '[data-part="title-bar"]',
    props: [{ name: "Title", kind: "SLOT", offers: ["title-text", "path-title"] }, { name: "End", kind: "SLOT", offers: ["nav-links", "theme-switch"] }],
    tree: {
      name: "title-bar",
      kind: "frame",
      wide: true,
      layers: [
        { name: "lights", kind: "copy", of: "lights" },
        { name: "title", kind: "slot", at: '> [data-part="title-bar-title"]', place: "centred", prop: "Title", layers: [{ name: "title-text", kind: "copy", at: '> [data-part="title-bar-title"]', of: "title-text" }] },
        { name: "end", kind: "slot", prop: "End", fill: true },
      ],
    },
  },
  {
    key: "nav-link",
    name: "Nav link",
    level: "Organisms",
    about: "One of a site's sections, in its Nav: in the grey, and where you are in the ink and underlined. It looks the same under the pointer as where you are. Part of Nav.",
    looks: { Theme, State: ["Rest", "Here"] },
    story: "organisms-nav--home",
    root: (look) => `[data-part="nav-link"]:nth-child(${look.State === "Here" ? 1 : 2})`,
    props: words("Work"),
    tree: { name: "nav-link", kind: "frame", layers: [{ name: "words", kind: "text", prop: "Words", style: "Nav link" }] },
  },
  {
    key: "nav-links",
    name: "Nav links",
    level: "Organisms",
    about: "A site's sections in a row, as many as it has, at the end of its Nav. Part of Nav.",
    looks: { Theme },
    story: "organisms-nav--nothing-current",
    root: '[data-part="nav-links"]',
    props: [{ name: "Links", kind: "SLOT", offers: ["nav-link"] }],
    tree: { name: "nav-links", kind: "frame", layers: [{ name: "links", kind: "slot", prop: "Links", layers: links() }] },
  },
  {
    key: "nav",
    name: "Nav",
    level: "Organisms",
    about: "A site's top bar, drawn as a Terminal window's: the title bar, its lights, where you are as the title, then the sections and the dark mode switch. The section you are in is set on its Nav link.",
    looks: { Theme },
    story: "organisms-nav--inside",
    root: '[data-part="nav"]',
    props: [],
    tree: {
      name: "nav",
      kind: "frame",
      wide: true,
      layers: [
        {
          name: "title-bar",
          kind: "copy",
          of: "title-bar",
          fill: true,
          slots: {
            Title: [{ name: "path-title", kind: "copy", at: '[data-part="path-title"]', of: "path-title", set: { Path: "~/work/garden" } }],
            End: [
              { name: "nav-links", kind: "copy", of: "nav-links", fill: true, slots: { Links: links("Work") } },
              { name: "theme-switch", kind: "copy", of: "theme-switch", look: ({ Theme }) => ({ Theme, State: "Rest" }) },
            ],
          },
        },
      ],
    },
  },
];

/** Figma has one default for a part's words in all its looks, so each chip's own are here. @type {ExampleMap[]} */
const chips = Object.entries({ Step: "Drafts the reply", Person: "Reads the draft", Focus: "Checks the facts", Outcome: "The reply" }).map(([Fill, Words]) => ({
  key: `chip-${Fill.toLowerCase()}`,
  name: `Chip: ${Fill.toLowerCase()}`,
  of: "chip",
  look: { Fill },
  set: { Words },
}));

/** The parts in use, each light and dark. @type {ExampleMap[]} */
export const examples = [...chips, { key: "nav", name: "Nav: inside Work", of: "nav" }];
