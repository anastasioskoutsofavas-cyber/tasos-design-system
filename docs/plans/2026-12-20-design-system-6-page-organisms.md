# Design system, plan 6: the page's organisms — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the three organisms that frame every page (the footer, the nav and the work list) by hand in React
and in Astro, with the same pixels in both. Publish their stories, release them as v0.7.0, then switch the live
site's footer, top bar and work list to them with nothing changed to the eye.

**Architecture:**
- **Where they go:** the existing workspaces, flat, as every part so far.
  - `@tasos/react` and `@tasos/astro` gain `Footer`, `Nav` and `WorkList`.
  - `@tasos/cases` gains their cases, and props that nest (a work item's list of types).
  - No new behaviour: the nav's reading progress and theme switch, and the work list's items, are parts that
    already carry theirs.
- **An organism is parts put together, plus the rules of its own elements.** It never restyles a part it holds:
  two rules for one element both weigh two element names, and stylesheet order would decide. What a caller wants
  different in a held part, it writes with its own class, as the site does today.
- **Content as slots and children, data as props,** as in plans 3 and 4: the footer's lines are content; the nav's
  sections and the work list's items are data, with the name and what was done as content in React.
- **Milestone 4 is split in four plans.**
  - This one: the footer, the nav and the work list.
  - Plan 7: the diagram. Its layout engine is framework-free TypeScript that both twins must share, and the Astro
    package ships only `.astro` files, so the engine needs a package of its own.
  - Plan 8: the window, the Terminal and the printout. A printout takes its face, size, line and link look from the
    window, and its picks go through the Terminal.
  - Plan 9: the portrait, from the React wrapper held on a local branch.

**Tech Stack:** as plan 4:
- React 19.3.1, Astro 7.5.2, TypeScript 5.9, Vite 8.4.4, Vitest 5, Playwright 1.66 (Chromium, WebKit).
- Storybook 11.0.7.
- The portfolio: Next 16.5.2.

**Spec:** [docs/design-system.md](../design-system.md), milestone 4: "Organisms, the same way, with the interactive
ones on the shared-behaviour pattern." The first sort lists the nav, the footer, the work list (as a list and as
cards), the window, the Terminal, the diagram, the printout and the portrait.

## Global Constraints

- **Plans 3 to 5 hold:**
  - every root carries `data-part="<part>"`, each named part `data-part="<part>-<name>"`;
  - `className` in React, `class` in Astro;
  - content as children and named slots, data as props;
  - cases use made-up content only;
  - one build or browser run at a time.
- **The weights of v0.6.0.**
  - A layout rule is `:where(…):not(tds-layout tds-layout)`, two element names.
  - A look is a bare `:where(…)`, nothing.
  - No rule sets both, and a border is written as longhands.
- **No site copy, route, endpoint or storage in an organism.**
  - The words an organism carries are about its own use: the nav's group is "Main", and a caller can replace it.
  - The work list keeps no view. The page round it says which view shows (`data-work-view`), as the work item
    already reads it.
- **An organism doesn't restyle a part it holds.** No rule of an organism names another part's `data-part` or class,
  and it passes no class of its own to a held part to change it. An organism's rules select its own classes (React's
  module classes, Astro's `tds-` classes), never a `data-part`: a router's link may write its own `data-part` over the
  one it is given, as the system's Link does.
- **What stays the site's:**
  - the top bar's fixed place, its title's room (`--menu-chars`, `--title-room`) and its phone rules;
  - the view switch over the work and the visitor's choice;
  - the footer's gutter;
  - the looks that must outweigh the site's own rules for every link: `a { color: inherit }`, `a:hover` and
    `:focus-visible`. A look weighs nothing, so these stay as site rules, as the work item's name already does.
- **The site's screenshots stay identical,** in both engines, at every width, light and dark.

## Review Focus

1. **A page in no section, such as a page not found.**
   - Expected: no link is marked current, and the bar draws as on any other page.
   - *Test: Task 3, the case `nothing-current` and "no link is current".*
2. **A page inside a section, such as a project inside Work.**
   - Expected: that section is marked `aria-current="true"`, not `"page"`.
   - *Test: Task 3, the case `inside` and "a page inside a section marks it true".*
3. **A footer with no command line, as when a site has no public code.**
   - Expected: one line, the status line, with no prompt glyph and no empty paragraph.
   - *Test: Task 2, the case `status-only` and "with no command, the footer is its status line".*
4. **A router's link in React.**
   - Expected: each section's link component is given its address, its class, `aria-current` and its label.
   - *Test: Task 3, "React: a router's link is given each section's address and state".*
5. **The work as cards on a 375px phone with touch.**
   - Expected: two cards to a row, each square, and the boxes hold under both resets.
   - *Test: Task 4, "on a phone the cards run two to a row, each square", and `work-list` in the resets' phone list.*

---

## The organisms

| Organism (spec) | React / Astro | The site switches | Stays the site's own (ruling) |
| --- | --- | --- | --- |
| footer | `Footer`: a command line (slot `command`, slot `comment`) and a status line (children / default slot) | the footer on every page | the words and links, the gutter, the room under a resting Terminal window (it sets `--footer-room`), the links' action colour over `a { color: inherit }` |
| nav | `Nav`: the title bar, the path title, the sections and the theme switch | the top bar | the sections, their routes and which is current; the bar's fixed place, title room and phone rules; the links' looks over `a:hover` |
| work list (as a list and as cards) | `WorkList`: the work items as a list, or as cards inside `data-work-view="cards"` | the home page's and the work page's list | the items, the view switch above it, the visitor's choice and the first-paint attribute; the name's looks over the link rules |

---

### Task 1: Two leftovers from plan 5

**Files:**
- Modify: `test/twins/view-switch.spec.ts`, `packages/react/test/page/caller.tsx`

**Interfaces:** none.

- [ ] **Step 1: Make the flaky keyboard test fail on purpose**

"React: the keyboard presses a view" failed twice on GitHub in Chromium, and passed when run again. The React twin
page mounts its switch after `load`, so the first Tab can land before the switch exists.

Run: `npx playwright test test/twins/view-switch.spec.ts -g "keyboard presses" --repeat-each 50 --workers 4`
Expected: at least one failure in `twins-chromium`, the Grid button not focused. If none fails in three runs, ledger a
ruling and go on: the change is then made unproven.

- [ ] **Step 2: Wait for the switch before the first key**

In both keyboard tests (React and Astro), wait for `group(page, "View")` to be visible before the first Tab.

Correct the comment at the top of `caller.tsx` to: "…the caller still wins, as a class outweighs every rule an atom
writes: its looks weigh nothing, its layout two element names."

- [ ] **Step 3: Run Step 1's command again**

Expected: all pass, three times running.

- [ ] **Step 4: Commit**

---

### Task 2: The footer

**Files:**
- Create: `packages/react/src/Footer.tsx`, `Footer.module.css`; `packages/astro/src/Footer.astro`
- Create: `packages/cases/src/footer.ts`; the two stories
- Modify: `packages/react/src/index.ts`, `packages/cases/src/index.ts`, both twin pages' `parts`, `test/twins/markup.spec.ts`

**Interfaces:**
- Produces, React: `Footer({ command, comment, className, children, ...rest }: FooterProps)`, where
  `FooterProps = { command?: ReactNode; comment?: ReactNode; className?: string; children: ReactNode } &
  Omit<ComponentProps<"footer">, "children">`.
- Produces, Astro: `<Footer class>` with the slots `command`, `comment` and the default slot. Other attributes go on
  the root.
- Markup:
  - `<footer data-part="footer">`;
  - only when there is a command: `<p data-part="footer-command">`, the command, then
    `<span data-part="footer-comment">` holding the comment, when there is one;
  - `<p data-part="footer-status">` holding the children.
- Rules, from the site's footer:
  - **Layout:** the root a grid, `gap: var(--type-body-line)`, `padding-block: var(--space-8)
    max(var(--space-16), calc(var(--footer-room, 0px) + var(--space-4)))`; both lines `margin: 0`; the command
    `overflow-wrap: anywhere`; the command's `::before` `content: var(--glyph-prompt) / ""` and
    `margin-inline-end: 1ch`.
  - **Looks:** the root in the ink; the prompt glyph, the comment and the status line muted; links in the action
    colour.
- `--footer-room`: the room a caller keeps clear under the last line, for something resting over the page's end.
  The README names it.
- Cases, all made up:
  - `full`: the command "git clone " with a link to "code.example/notes", the comment " # the code", and a status
    line "© 2026 A. Writer · " with links "Profile" and "Notes".
  - `status-only`.
  - `room`: `full`, drawn in an element setting `--footer-room: 120px`.
  - `full-dark`.

- [ ] **Step 1: Write the cases and the markup tests, then run them**

In `markup.spec.ts`, for both frameworks:
- "the footer is a command line and a status line": two `p` children, the command's text starts with the command,
  the glyph is not in the accessible text.
- "with no command, the footer is its status line": one `p` child, the status line, and no element in the footer
  draws the prompt glyph.
- "the room under the footer grows with --footer-room": `room`'s bottom padding is 136px, `full`'s 64px.

Run: `npx playwright test test/twins -g "footer"`
Expected: FAIL, as the part doesn't exist.

- [ ] **Step 2: Write `Footer` in both frameworks, its cases' frame width (64ch) and its stories**

- [ ] **Step 3: Run lint, typecheck, the unit tests and the twins**

Expected: all pass. Every case is byte-equal between React and Astro in both engines, and holds under both resets.

- [ ] **Step 4: Commit**

---

### Task 3: The nav

**Files:**
- Create: `packages/react/src/Nav.tsx`, `Nav.module.css`; `packages/astro/src/Nav.astro`
- Create: `packages/cases/src/nav.ts`; the two stories
- Modify: `packages/react/src/index.ts`, `packages/cases/src/index.ts`, both twin pages' `parts`, the React twin
  page's probes, `test/twins/markup.spec.ts`

**Interfaces:**
- Consumes: `TitleBar` (its `end` slot), `PathTitle` (`path`, `reading`), `ThemeSwitch`, all v0.6.0.
- Produces, React: `Nav<C extends ElementType = "a">({ items, current, inside, path, reading, label, link,
  className, ...rest }: NavProps<C>)`, where:
  - `NavItem = { key: string; href: string; label: ReactNode }`;
  - `current?: string`, the key of the section you are in;
  - `inside = false`: you are inside that section, not on its own page;
  - `path: string` and `reading = false`, handed to the path title;
  - `label = "Main"`, the navigation's name;
  - `link?: C`, the anchor: `"a"` by default, or a router's link. It is given `href`, `className`,
    `data-part="nav-link"`, `aria-current` and the label.
- Produces, Astro: `<Nav items current inside path reading label class>`, `items` of `{ key, href, label }` with the
  label as words. Other attributes go on the root.
- Markup:
  - `<header data-part="nav">`;
  - the title bar, its title the path title;
  - in the title bar's end: `<nav aria-label={label} data-part="nav-links">`, one
    `<a data-part="nav-link">` per section, then the theme switch;
  - the current section's link: `aria-current="page"`, or `"true"` when `inside`.
- Rules, from the site's nav:
  - **Layout:** the links' `nav` a flex row, centred, `gap: var(--space-4)`, `margin-inline-start: auto`; each link
    `inline-flex`, centred, `min-height: var(--term-bar)`, `font-size: var(--term-title-size)`.
  - **Looks:** a link muted, `text-decoration-line: none`; under the pointer or current, in the ink, underlined,
    `text-underline-offset: 4px`.
- Cases, all made up, with the sections "notes:", "Work", "About" and "Index":
  - `home`: the first current, the path "~".
  - `inside`: "Work" current and inside, the path "~/work/garden".
  - `nothing-current`: the path "~/lost".
  - `home-dark`.

- [ ] **Step 1: Write the cases and the markup tests, then run them**

In `markup.spec.ts`, for both frameworks:
- "the nav names its sections, and marks where you are": a navigation named "Main", four links, the first
  `aria-current="page"`.
- "a page inside a section marks it true": in `inside`, "Work" is `aria-current="true"`.
- "no link is current": in `nothing-current`, no `aria-current`.
- "React: a router's link is given each section's address and state": a probe draws the nav with a link component
  that writes what it was given into `data-given`; each link's `href`, class and `aria-current` arrive.

Run: `npx playwright test test/twins -g "nav"`
Expected: FAIL.

- [ ] **Step 2: Write `Nav` in both frameworks, its frame, the probe and the stories**

A nav's case is drawn the page's width, as a title bar's is (`frame.css`).

- [ ] **Step 3: Run lint, typecheck, the unit tests and the twins**

Expected: all pass, every case byte-equal, and the theme switch in `home` still turns the theme in both.

- [ ] **Step 4: Commit**

---

### Task 4: The work list

**Files:**
- Modify: `packages/cases/src/case.ts` (props that nest), both twin pages and both Storybooks where they read props
- Modify: `test/twins/css.ts` (`grid-template-columns` is layout)
- Create: `packages/react/src/WorkList.tsx`, `WorkList.module.css`; `packages/astro/src/WorkList.astro`
- Create: `packages/cases/src/work-list.ts`; the two stories
- Modify: `packages/react/src/index.ts`, `packages/cases/src/index.ts`, `packages/cases/frame.css`,
  `test/twins/resets.spec.ts` (the phone list), `test/twins/work-item.spec.ts`

**Interfaces:**
- Produces, from `@tasos/cases`: `Prop` takes plain values, lists and records at any depth:
  `type Prop = Plain | readonly Prop[] | { readonly [key: string]: Prop }`. `Item` stays, as a flat record.
- Consumes: `WorkItem` (v0.6.0) and `WorkType` from `@tasos/tokens`.
- Produces, React: `WorkList<C extends ElementType = "a">({ items, start, link, className, ...rest }:
  WorkListProps<C>)`, where:
  - `WorkListItem = { key: string; name: ReactNode; href: string; symbol: string; types: readonly WorkType[];
    did?: ReactNode }`;
  - `start = 1`, the first item's number;
  - `link` is handed to every work item.
- Produces, Astro: `<WorkList items start class>`, each item's name and what was done as words.
- Markup: `<ul role="list" data-part="work-list">`, one work item per item, numbered from `start`. The work list is
  not one of the cases' list parts: it is its own list, drawn in a plain frame.
- Rules, from the site's work list:
  - **Layout:** `margin: 0`, `padding: 0`, `list-style: none`; a grid, `gap: 0`. Inside any element with
    `data-work-view="cards"`:
    `grid-template-columns: repeat(var(--cards-columns), minmax(0, 1fr))` and `gap: var(--space-2)`.
  - **Looks:** none.
- Cases, all made up (names such as "notes.example", "garden", "ledger"):
  - `rows`: three items, the second with two types.
  - `cards`: five items, drawn in an element with `data-work-view="cards"`.
  - `start`: `rows` from 7.
  - `rows-dark`.
  - `cards-dark`.
- `frame.css`: a work list is drawn 64ch wide as rows, and as cards 720px wide, never wider than the page.

- [ ] **Step 1: Write the cases and the tests, then run them**

- In `work-item.spec.ts`, for both frameworks:
  - "a work list numbers its items from its start": the numbers read 1, 2, 3, and 7, 8, 9 in `start`.
  - "as cards, the work runs as many to a row as the page gives": in `cards` at 800px, four to a row.
  - "on a phone the cards run two to a row, each square": at 375px with touch, two to a row, width equal to
    height.
- Add `work-list` to `resets.spec.ts`'s phone list.

Run: `npx playwright test test/twins -g "work-list|work list"`
Expected: FAIL. The cases don't typecheck until `Prop` nests.

- [ ] **Step 2: Let props nest in `case.ts`, the twin pages and the Storybooks; add `grid-template-columns` to
  `css.ts`**

Run: `npm run typecheck && npx vitest run`
Expected: PASS, and every existing case still byte-equal (`npx playwright test test/twins/twins.spec.ts`).

- [ ] **Step 3: Write `WorkList` in both frameworks, its frame rules and its stories**

- [ ] **Step 4: Run lint, typecheck, the unit tests and the twins**

Expected: all pass, every case byte-equal, and the phone run holds under both resets.

- [ ] **Step 5: Commit**

---

### Task 5: Release v0.7.0

**Files:**
- Modify: every package's version, `README.md`, `docs/release-notes/v0.7.0.md` (create)

- [ ] **Step 1: The README and the notes**

- The README's parts list gains the three organisms, and "Styling a part from outside" says:
  - an organism doesn't restyle a part it holds; give the part your own class for what you want different;
  - the footer keeps `--footer-room` clear under its last line.
- The notes say what each organism is, what stays the caller's (the table above, in general words), and that props
  in the cases now nest.

- [ ] **Step 2: Run the release check**

Run: `node scripts/release-rules.mjs v0.7.0`, then the full suite.
Expected: all pass.

- [ ] **Step 3: Pull request, checks, merge, tag `v0.7.0`**

Expected: the release workflow attaches five tarballs.

---

### Task 6: The site wears the organisms (portfolio), and goes live

**Files (portfolio):**
- Modify: `package.json`, `package-lock.json`
- Modify: `src/components/Footer.tsx`, `Footer.module.css`, `Nav.tsx`, `Nav.module.css`, `WorkList.tsx`,
  `WorkList.module.css`

**Interfaces:**
- Consumes: `Footer`, `Nav`, `WorkList` from `@tasos/react` 0.7.0.

- [ ] **Step 1: Install v0.7.0 and switch the three**

- **The footer:** `Footer` with the site's command, comment and status line as they are, its gutter class, and
  `--footer-room` set from the resting window's room (`--window-room`).
  - The site keeps: the links' action colour, as `.footer a`, to outweigh `a { color: inherit }`.
  - The site drops: the rules the footer now carries.
- **The nav:** `Nav` with the four sections, `current`, `inside`, the path and `reading` as `SiteNav` gives them,
  and as `link` a site component: the section link with the site's link class added, so the links' looks keep their
  selectors and weights, over `a:hover`, `:focus-visible` and the Link atom's. The root keeps `data-navbar`, the bar's
  class and its `--menu-chars`.
  - The site keeps, re-pointed from the classes it gave the held parts to their `data-part` under the bar's class:
    the phone rules (no title below 768px, no lights below 360px, the closer gaps) and the moon as tall as the bar.
    It keeps the fixed place and the title room as they are.
  - The site drops: the links' and the sections' layout, which the nav now carries.
  - The stale comment "the five sections" becomes "the four sections".
- **The work list:** `WorkList` with `workList()`'s items, each name with its break before a web address's ending,
  and `link={IntentNextLink}`. The view switch stays above it as it is.
  - The site keeps: the name's looks over the link rules, re-pointed from the item's class to
    `.list > [data-part="work-item"] > [data-part="work-item-name"]`: one class more on every one of them, so they
    keep their order among themselves.
  - The site drops: the list's grid and cards rules, which the organism now carries, and the card's tags margin,
    which the work item has carried at two elements' weight since v0.6.0.

- [ ] **Step 2: Check the build**

Run: `npm run build`, then count `:not(tds-layout tds-layout)` in the built CSS.
Expected: the build passes, the count equals the package's React sheets the site imports, and no weighted rule
carries a border's colour.

- [ ] **Step 3: Run every check**

Run: the unit tests, types, lint (as CI runs it), the browser tests, then the screenshot check against the live
site's baselines.
Expected: all pass, and every screenshot is identical. A shot that changes is a rule the site dropped or re-pointed
wrongly: fix the site's rule, never the baseline.

- [ ] **Step 4: Commit, pull request, checks, merge; it goes live, and is checked live in both engines, light and
  dark**

---

## After the plan

- Plan 7, the diagram: its engine in a package both twins share, its board, boxes, lines and notes as organisms'
  rules, and the site's drawings switched.
- Plan 8, the window, the Terminal and the printout, on the shared-behaviour pattern.
- Plan 9, the portrait.
