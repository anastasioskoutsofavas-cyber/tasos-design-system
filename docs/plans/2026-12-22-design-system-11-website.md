# Milestone 6: the website

> Executed natively, task by task, tests first; one fresh review at the end of each pull request.

**Goal:** the design system's own website: a map of the whole system as its home, and a page for every part, showing the
part itself in each framework that has it, with its code.

**Spec:** [design-system.md](../design-system.md), goal 8 and milestone 6. Ticket: TAS-81.

**Architecture:** the Astro site already in `website/`, drawn with `@tasos/astro`'s own parts. What the map and the tree
show is read from the code when the site is built, never written down twice. Every framework's version of a part has a page
of its own, so the switch between them is five links.

## What a visitor gets

- **Home, the map.** Five lanes, left to right: tokens, atoms, molecules, organisms, the live site. Every part is a chip and
  a link. Point at one, or tab to it, and its whole chain lights up, from its tokens to the live site, joined by lines; the rest
  steps back. Press it and its page opens. On a phone the lanes stack as lists and a tap opens the page.
- **A part's page, a Terminal session.** The top bar says where you are (`~/system/atoms/glyph`). Down the side, the system
  as a folder tree, this part marked. In the middle: the part's name and one line on it, the switch, the part live, case by
  case, and the code. On a phone the tree is folded away above it. Under them, what it is made of and where it is used, as links. A status line at the foot.
- **The switch.** Astro, React, Vue, Svelte, Angular, each marked by hand or compiled. A framework that has no version of
  this part is named, with why, and is not a link.

## Decisions

1. **One address for each framework's version:** `/glyph/` is Astro's, `/glyph/react/`, `/glyph/vue/` and so on the others'.
   About 133 pages. A visitor can link to one; it works without JavaScript; and a framework's code loads only on its own pages.
   *If wrong:* the switch reloads the page, which a client-side switch would not.
2. **What is made of what is read from the code:** a part's imports in `packages/astro/src`, through `pieces/`, and the token
   names its styles use. Five parts are made of no other part and used in none (`Footer`, `Key`, `ViewSwitch`, `Window` and
   `WordPortrait`); their chain is their tokens and the live site, if it uses them. No line is made up. The level (atom, molecule, organism) is a list in `packages/cases`, which a test holds to the parts that have cases.
   *If wrong:* a part that draws another's look without importing it, as `Window` draws its own lights, shows no line. That is
   the truth of the code.
   **The live site is another repository,** so what it uses is a short list kept here, written by a script from the site's
   imports, with the site's version beside it.
3. **Pointing and focus light; pressing opens.** On a touch screen a tap opens the page, which says the same two things in
   words. *If wrong:* phones don't see the lit map without a keyboard. The page they land on has it.
4. **A part that doesn't change once drawn sends no framework,** in any of the five: it is rendered on the server and left. A
   page's own frame has a small script (the moon, the path title), and nothing more loads. The interactive parts are listed
   once, by name, and a test opens every page and holds it to that list.
   Each framework has one wrapper that takes a part's name and a case's name, as text, and finds both itself: Astro can't
   start a part chosen by a variable, nor hand a function to one. A second wrapper holds the interactive parts only.
5. **The code shown is the use of the case on screen,** written out for the framework, with the part's own source a click
   away on GitHub. Long data (a portrait's grid, a diagram's spec) and a Terminal's answers are named variables, not printed. Not the source on the page: the compiled versions' is not for reading.
6. **Cases that only show a state or the dark theme are left out:** the visitor's own pointer and the moon show those.
7. **A window is shown in a page of its own, in a frame.** It places itself against the screen, so in an example it would lie
   over the page. The frame is its screen: it drags, folds and fills that. The Terminal, with no window round it, needs none.
8. **Nothing new in the look.** Tokens, the existing parts, and layout of the site's own. The portrait shown is the made-up bust.

9. **The map has no script** (settled while building it): its lines are placed when the site is built and its lighting is CSS.
10. **The tokens have a page,** `/tokens/`, each with its value in light and dark: the map's token chips lead there.

## Global constraints

- Everything stays under the base path `/tasos-design-system/`. No request leaves the site.
- Light first; the moon; 375px to 1920px with no sideways scroll; keyboard; reduced motion; axe finds nothing, light or dark.
- Four new packages, for pull request B only, once the owner agrees: `@astrojs/react`, `@astrojs/vue`, `@astrojs/svelte` and
  `@analogjs/astro-angular` (milestone 0 tried the last).
- No contact details, no content of the portfolio's.

## Review focus

1. **No JavaScript.** Expected: the map is five lists of links, every page reads whole, every version of a still part shows. *Task 2, 4.*
2. **A long name, or a wide part (the diagram, a window), on a phone.** Expected: it scrolls in its own box, never the page. *Task 4.*
3. **A window or a Terminal shown live.** Expected: it stays in its frame, dragged or filling its screen, and never covers the page. *Task 4.*
4. **Two `<nav>`s, two `<footer>`s, headings inside examples.** Expected: the page has one main landmark and one h1; on `/nav/` the site's own bar and the example's have different names. *Task 4.*
5. **A part added later.** Expected: it appears on the map, in the tree and with pages by being given cases and a level; without a level, a test fails and names it. *Task 1.*

---

## Pull request A: the map

### Task 1: The system, read from the code

**Files:** create `website/src/system.ts`, `website/test/system.test.ts`, `packages/cases/src/levels.ts`; modify `packages/cases/src/index.ts`.

**Produces:**
```ts
type Level = "atoms" | "molecules" | "organisms";
export const levels: Record<Part, Level>;              // packages/cases
type Node = { part: Part; name: string; level: Level; about: string; madeOf: Part[]; usedIn: Part[]; tokens: TokenGroup[]; onSite: boolean; frameworks: Framework[] };
export const system: Node[];                            // website/src/system.ts
```
- [ ] Tests: every part with cases has a level and one line about it; `nav` is made of `path-title`, `theme-switch` and `title-bar`, no more; `lights` is used in `title-bar` alone; `printout` is made of `link`, which only its piece imports; `key` is made of nothing and used in nothing; no part is made of a part of a higher level; `window`, `printout`, `terminal` and `word-portrait` are Astro and React only; each part's level is the one its Storybook story gives. Expected: FAIL, no such module; then PASS.

### Task 2: The page's frame and the map

**Files:** modify `website/src/layouts/Page.astro`, `src/pages/index.astro`; create `src/components/Map.astro`, `src/map.ts`; extend `website/test/website.spec.ts`.

- [ ] Tests: the top bar is the system's `Nav`, its moon keeps the choice; every part is one link to its page; pointing at `lights` lights `title-bar`, then `nav` and `diagram`, then the live site, and its token groups, and nothing else, with a line for each direct step; tabbing does the same; leaving clears it; at 375px no lines and no sideways scroll; without JavaScript every link is there; axe, light and dark. Expected: FAIL, then PASS.
- [ ] In the preview. Then a page for each part that exists only as far as its name, its line and its two lists, so no link on the map leads nowhere.
- [ ] Review, checks, merge: it is published.

## Pull request B: the parts' pages

### Task 3: Five frameworks in one site

- [ ] Add the four integrations. One test page draws `glyph` in all five, on the server, and `theme-switch` working in all five. Expected: the pixels of the twin tests, and no framework's script on the glyph's. First of all in this pull request: it carries the most risk.
- [ ] If Angular won't build beside the others (it needs TypeScript 6.0, the repository has 5.9), its pages mount the built package in the browser, as `test/compiled` does already, and say so without JavaScript.

### Task 4: The page

**Files:** create `website/src/pages/[part]/index.astro`, `src/pages/[part]/[framework].astro`, `src/components/{Tree,Switch,Example,Code}.astro`, `src/usage.ts`, `test/usage.test.ts`, `test/parts.spec.ts`.

**Produces:** `usage(part, c: Case, framework): string`, the code that draws the case.
- [ ] `usage` tests: a plain part, one with words inside, one with a named slot, one with data, the portrait, in each framework; each result is compiled by its framework's own compiler. Expected: FAIL, then PASS.
- [ ] Page tests, over every page: one h1, the right part in the right framework, no console error, no request that fails, no sideways scroll at 375px, no framework's script on a still part's page; the window dragged and filled in its frame; axe over each part once in each theme.
- [ ] In the preview, by level as they come. Review, checks, merge: it is published.

### Task 5: Close

- [ ] README's first lines and the repository's link lead to the website; Storybook's front door links back. The ticket is closed with the rulings and the deferred minors.
