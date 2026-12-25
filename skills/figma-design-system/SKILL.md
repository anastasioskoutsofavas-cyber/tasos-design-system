---
name: figma-design-system
description: Use when someone wants the design system in their code drawn in Figma, such as React components with a Storybook and CSS variables turned into Figma variables, components, variants, properties and slots, or wants a Figma file that was made from code brought up to date after the code changed.
---

# Design system from code to Figma

The scripts here measure a project's own examples in a browser and write a **kit**: `kit.json` and a picture of every look. A Figma plugin draws the kit. You write one settings file. It says what a browser can't show: which looks a part has, which words and slots it takes, and which layers are copies of another part.

**Every size and colour is measured.** If one looks wrong, the fix is in the code, the example or the selector, never a number in the settings or in `kit.json`.

## The order of work

1. **Look.** Find each of these in the project:
   - the tokens: CSS variables set on `:root`, whichever stylesheet they are in. The scripts read them from the browser, so there is no list to write
   - what turns dark on: an attribute or a class on the page's root, or only the computer's own setting (`prefers-color-scheme`). If there is no dark theme, stop and tell the person: a kit needs a light and a dark look
   - the fonts: whether the page loads one of its own (`@font-face`, Google Fonts). If its CSS names only ones that come with a computer (`system-ui`, `Arial`), Figma can't load them for everyone, so the person chooses another to draw in. Suggest Inter, which Figma always has
   - the Storybook: a built folder with `index.json` in it, or a running address. Story ids are the keys of `entries` in `index.json`
   - each component's props and CSS
2. **Write the settings** at `figma/settings.mjs`, from the example below. Start with three or four parts, small ones before the ones made of them. If the code has only the computer's fonts, put Inter in `fonts`: the person agrees to it, or names another, in step 4.
3. **Check them:** `node .claude/skills/figma-design-system/scripts/generate.mjs figma/settings.mjs --check`. It measures everything and writes nothing. Put right what it says is wrong and run it again, until it says "The kit can be made", or names only what it waits for: a commit, or a font this computer doesn't have. What it lists under that is for your next message.
4. **Show the person the parts and ask.** Your message is this table, one row for each part, then your one question:

   | Part | Level | Looks | Words and slots | Made of |
   | --- | --- | --- | --- | --- |
   | Button | Atom | Size: Small, Large | Label "Save" | |
   | Card | Molecule | | Title "Water the ferns"; Body slot, offers Button | Button |

   Every part is drawn in light and dark; say that once, above the table. Under it, list what you couldn't tell from the code, and what the check says won't be in Figma, in plain words. If it says that a map leaves something out, or has no frame for it, give that a layer first and check again, unless it isn't the part's own. If it says that code isn't in a commit, ask them to commit it, or whether you may. If it says that the font chosen isn't on this computer, ask them to install it, or to name one that is. If the code has only the computer's fonts, add: "Your code uses the computer's own font, which Figma can't load for everyone. I'll draw it in Inter, or in another you name." End with: "Is this what each part is made of? I'll make the kit once you say yes." **Your turn ends there.** The answer comes from the person; the names and the structure are theirs to live with in Figma.
5. **Make the kit** after the yes: the same command without `--check`. It writes all of the kit or nothing, with the reason.
6. **Read what it says.** It prints the fonts the person chose, each token that isn't a variable, with its reason, and what Figma won't show, such as a picture behind a box or a gradient that goes round. Look at two or three of the pictures: the right part, in the right state, in the right font.
7. **Tell the person** how many variables, parts and looks there are (a colour is two variables, one for light and one for dark), every line it printed in plain words, and the next step. If they don't have the plugin yet, it is in the same repository as this skill: <https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/tree/main/figma/plugin>. Its README says how to build it, once. Then: in the Figma desktop app, open a new, empty file, run the plugin "Design system from code", choose the kit's folder, read the list, press Draw, then Check, then Compare.

To bring a Figma file up to date, do 5 to 7 again and choose the new kit in the same file. Check and ask again (3 and 4) only if the parts changed. What the person added or moved in Figma stays; a value they changed by hand is listed before the code's is written over it.

## The settings

```js
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const Theme = ["Light", "Dark"]; // every part has both

export default {
  project: "fern", // kept in the Figma file: a kit with another name is refused there, so don't change it later
  version: "0.3.0",
  folder: here(".."), // the repository
  source: ["src"], // the folders the kit describes: they must be committed
  storybook: here("../storybook-static"), // or "http://localhost:6006/"
  build: "npm run build-storybook", // named in a message when a story is missing; leave it out for a running address
  dark: { attribute: "data-mode", on: "night" }, // add off: "day" if light has a value too; or { class: "dark" }; or "computer", when only the computer's own setting turns it on
  // fonts: { "sans-serif": "Inter" }, // only where the code has just the computer's fonts: the one the person agreed to, for each kind ("sans-serif", "serif", "monospace")
  ground: { paper: "page", ink: "copy" }, // two colour tokens, by their CSS names without the "--": what parts are shown on, and labelled in; add dark: { paper, ink } if the dark theme takes others
  out: here("kit"), // a folder of its own: the scripts write nothing in one that holds other files
  parts: [
    {
      key: "button", // never changes: Figma's part is found by it
      name: "Button",
      level: "Atoms", // or Molecules, Organisms
      about: "Does something. Large is for the one thing a page is for.",
      looks: { Theme, Size: ["Small", "Large"], State: ["Rest", "Hover", "Focus"] },
      states: { Hover: ["hover"], Focus: ["focus-visible"] },
      story: (look) => `forms-button--${look.Size.toLowerCase()}`,
      root: ".fern-button", // the part's own element in the story
      props: [{ name: "Label", kind: "TEXT", default: "Save" }],
      tree: {
        name: "button",
        kind: "frame",
        layers: [{ name: "label", kind: "text", prop: "Label", style: (look) => (look.Size === "Large" ? "Button, large" : "Button") }],
      },
    },
    {
      key: "card",
      name: "Card",
      level: "Molecules",
      about: "A title, and anything under it.",
      looks: { Theme },
      story: "surfaces-card--with-a-button",
      root: ".fern-card",
      props: [{ name: "Title", kind: "TEXT", default: "Water the ferns" }, { name: "Body", kind: "SLOT", offers: ["button"] }],
      tree: {
        name: "card",
        kind: "frame",
        layers: [
          { name: "title", kind: "text", at: "> .fern-card__title", prop: "Title", style: "Card title" },
          {
            name: "body", kind: "slot", at: "> .fern-card__body", prop: "Body",
            layers: [{ name: "button", kind: "copy", of: "button", look: ({ Theme }) => ({ Theme, Size: "Small", State: "Rest" }) }],
          },
        ],
      },
    },
  ],
};
```

A variable's name comes from its CSS name. When two or more start with the same word, that word is a group: `--space-2` and `--space-4` become `space/2` and `space/4`; `--page` alone stays `page`. A token with another value on a wider screen is a variable for each width.

Tokens that never become CSS variables, such as ones kept in JavaScript, need a small reader of your own: `tokens: () => ({ variables, skipped })` in the settings. The type is `Variable` in `scripts/kit-format.mjs`. Give an opacity as the code has it, 0.5: the scripts write it as Figma counts it, in hundredths.

## A layer

| Field | What it says |
| --- | --- |
| `kind` | `frame` a box, `text` an element's words, with those of a bold word or a link among them, or a field's value or placeholder, `shape` an `<svg>`, `copy` a copy of another part, `slot` a place that takes anything |
| `at` | its element, from the part's root. Left out, it is the root itself; for a copy, the element its own part is found by |
| `prop` | the part's property that reaches it |
| `style` | its text style. Two that differ in size, line, weight, font, capitals or the space between letters need two names |
| `of`, `look`, `set` | for a copy: which part, in which look (one value for every look that part has), with which words |
| `slots` | for a copy: what it holds in its part's slots, `{ Body: [layers] }`. Never a `slot`: Figma makes a plain box of one put there. Put what it starts with there instead, which people can change in every copy. Where something else has to fill it, make the copy a `frame` |
| `layers` | what is inside, in order. For a slot, what it holds at first |
| `place` | only to put right what was measured. A layer its CSS takes out of the row (`position: absolute`), or moves (`translate`) in a box of its own size, keeps its distance from the sides, or from the middle, by itself. `"centred"` holds one over the middle, `"row"` keeps one in the row |
| `wide`, `fill` | `wide`: the part fills its page. `fill`: the layer takes what is left of its row. That is measured, so say it only for a slot without `at`, or to put right what was measured |
| `bare` | a box that only holds: what is in it is measured, it isn't |

**Slot or words?** Look at how the part is used. If its type is `string`, or every use in the code and the stories passes plain words, it is a `TEXT` property. If any use passes an element, a list or another part, it is a `SLOT`. When the type allows more than the uses show, say so in the list under your table. `offers` names the parts that usually go in a slot.

**Copy or frame?** If the code renders another component there, it is a `copy`. That is what makes one change in Figma reach every place.

**Which looks?** One for each value of a prop that changes how the part looks, and one for each state its CSS styles (`:hover`, `:focus-visible`, `:active`). `Theme` comes first in every part, `Light` then `Dark`. `examples: [{ key, name, of, look, set }]`, beside `parts`, puts a filled-in copy in the file's Examples.

## When it stops

| It says | Do this |
| --- | --- |
| The code has changes that aren't in a commit | Ask the person to commit, or whether you may. The kit names its commit |
| … names X, but the browser drew it in Y | The examples don't load the font. Load it there, or ask the person to install it; don't rename the token |
| No colour changes when … | `dark` doesn't turn the theme on. Look at what the code puts on the page's root, or whether only `prefers-color-scheme` does it |
| … holds other files | `out` names a folder that isn't the kit's. Give the kit a folder of its own |
| …, the font chosen for Figma, isn't on this computer | Ask the person to install it, or to name one that is, and check again. Inter is free: <https://fonts.google.com/specimen/Inter> |
| … comes with a computer, so Figma can't load it | Ask the person which font to draw it in, then name it in `fonts`, as the message shows |
| … has the text style X, but not its size, line, weight, font, capitals or the space between letters | Give that layer a style name of its own |
| … words aren't one piece of text of its own | `at` points at a box round the words. Point it at the element that holds them |
| … is a drawing in its map (shape), and its element is … | Point `at` at the `<svg>`. An icon that is a picture or a letter of a font can't be a `shape`: leave it out and say so |
| … is the same colour in both themes | The dark parts take other tokens than the light ones, as with Tailwind's `dark:`. Name the dark paper and ink too, as the message shows |
| … isn't in its story: there is no … | `at` starts at the part's root. Open the story and look. If only some looks have that element, leave the layer out and say so under your table: every look of a part has the same layers |
| …'s story isn't in the Storybook | Take the id from `index.json`, or build the Storybook again |
| Playwright isn't installed | Ask before you install it; the message has the command |
