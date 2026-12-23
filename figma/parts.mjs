// What each part drawn in Figma is made of: its looks, its words and slots, and which layers are copies of another part.
// How it looks is measured from its Storybook, so there is no size and no colour here.

/** @typedef {import("../skills/figma-design-system/scripts/parts.mjs").PartMap} PartMap */
/** @typedef {import("../skills/figma-design-system/scripts/generate.mjs").ExampleMap} ExampleMap */

const Theme = ["Light", "Dark"];
/** A state is a look of its own in Figma: under the pointer, and reached from the keyboard. */
const State = ["Rest", "Hover", "Focus"];
const states = { Hover: ["hover"], Focus: ["focus-visible"] };
const words = (/** @type {string} */ first) => [{ name: "Words", kind: /** @type {const} */ ("TEXT"), default: first }];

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
];

/** The parts in use, each light and dark. Figma has one default for a part's words in all its looks, so a chip's own are here. @type {ExampleMap[]} */
export const examples = Object.entries({ Step: "Drafts the reply", Person: "Reads the draft", Focus: "Checks the facts", Outcome: "The reply" }).map(([Fill, Words]) => ({
  key: `chip-${Fill.toLowerCase()}`,
  name: `Chip: ${Fill.toLowerCase()}`,
  of: "chip",
  look: { Fill },
  set: { Words },
}));
