# Design system, plan 4: the page's molecules — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the page's molecules (the title bar, the path title with how far you've read, the view switch, the work
item as a row or a card, and the diagram's small parts) by hand in React and in Astro, with the same pixels in both.
Publish their stories and release them as v0.5.0. Then switch the live site's bar, work list and drawings to them,
with nothing changed to the eye.

**Architecture:**
- **Where they go:** the existing workspaces, as in plan 3.
  - `@tasos/react` and `@tasos/astro` gain the molecules.
  - `@tasos/behaviour` gains how far you've read and the view switch's clicks for Astro.
  - `@tasos/tokens` gains the diagram's small type and two type names.
  - `@tasos/cases` gains their cases, and a way to draw a case inside an attribute or a list.
- **Slots carry content, props carry data,** as in plan 3: a title, a name or what was done is content; views, types,
  steps and key items are data.
- **A look that must be right before scripts run keys on an attribute the page already has.**
  - The work item draws as a card inside any element with `data-work-view="cards"`. The site sets that attribute on
    its page before the first paint, so its cards are right from the first paint.
  - The view switch keys its pressed look on `aria-pressed`, which is the state screen readers hear. The site keeps
    its own rules that draw the choice from its page's attribute before its scripts run.
- **How far you've read follows the theme switch's pattern.**
  - The behaviour is framework-free.
  - React calls it from an effect.
  - Astro's script attaches it on load and on `astro:page-load`, and lets go on `astro:before-swap`.
- **The live site:**
  - The top bar, the drawings' bars and the style guide's window sample become the title bar.
  - The bar's title becomes the path title.
  - The work list's switch and items become the view switch and the work item.
  - The drawings' chips, flows, tags and keys become the diagram parts.
  - Task 1 first extends the screenshot check to see these parts at work. The check must stay identical.

**Tech Stack:** as plan 3:
- React 19.3.1, Astro 7.5.2, TypeScript 5.9, Vite 8.4.4, Vitest 5, Playwright 1.66 (Chromium, WebKit).
- Storybook 11.0.7.
- The portfolio: Next 16.5.2.

**Spec:** [docs/design-system.md](../design-system.md), milestone 3: "Molecules, the same way." Plan 3 took the
Terminal's molecules; this plan takes the rest of the spec's list.

## Global Constraints

- **Plan 3's Global Constraints hold:**
  - every molecule's root carries `data-part="<molecule>"`, each named part `data-part="<molecule>-<part>"`;
  - `className` in React, `class` in Astro;
  - each of its own rules is one `:where()`, followed at most by one pseudo-element;
  - content as children and named slots, data as props;
  - cases use made-up content only;
  - one build or browser run at a time.
- **No site copy, route, endpoint or storage in a molecule.**
  - The words a molecule carries are about its own use: "zsh" and "less" in the path title, "View" for the view
    switch's group, "Key" for the key. A caller can replace each.
  - The view switch keeps no choice. The site keeps the visitor's choice, as it does now.
- **Live values.** Where the site draws a part several times with different values, the molecule takes the live
  site's: the top bar's for the title bar. A caller whose drawing differs keeps the difference as its own class.
- **What a site's own rules for elements outrank.** Each rule here weighs nothing, so a site's rule for an element
  (`a:hover`, `:focus-visible`) beats it. Today this reaches two rules, both in the work item. Task 8 keeps a site rule
  for each, named in its step. The owner's open question about the parts' weight stays open; this plan doesn't answer
  it.
- **Breakpoints:** a molecule's phone rules use the tokens' `md` breakpoint, 767px, written in its media query with a
  comment naming the token.
- **The portfolio's tests:**
  - What they check stays the same.
  - A selector may move to `data-part`.
  - A test that guards code that moved, moves with it, its assertions kept.
  - The counts are recorded on both sides.

## Review Focus

1. **An Astro site with the client router, and a path title that reads.**
   - Expected: each page move leaves exactly one reader. The listeners on `window` from the page before are removed.
   - *Test: Task 3, "Astro: page moves leave one reader".*
2. **A long path in a narrow bar.**
   - Expected: the path gives way, cut with an ellipsis. What runs after it ("— zsh", "— less — 42%") shows whole.
   - *Test: Task 3, the case "long".*
3. **A title that isn't drawn, or a page that fits the window.**
   - Expected: a hidden title reads nothing and listens only to its own size. A page with nothing to read through
     says "zsh".
   - *Test: Task 3, "a title that isn't drawn reads nothing" and "a page that fits says zsh".*
4. **A card holding a long, unbroken name, at a phone's column width.**
   - Expected: the name breaks inside the card, and the card stays square.
   - *Test: Task 5, the case "card-long-name".*
5. **A visited item, with its rules inside `:where()`.**
   - Expected: it is struck through in grey in both engines.
   - *Test: Task 5, "a visited item is struck through", and Task 1's `work-row-visited`.*

---

## The molecules

| Molecule (spec) | React / Astro | The site switches | Stays the site's own (ruling) |
| --- | --- | --- | --- |
| title bar | `TitleBar`: the lights, a centred title (its element chosen by the caller), an `end` slot | the top bar; the diagrams' and the plugins' bars; the style guide's window sample | the top bar's fixed place, its title's room and its phone rules; the skills drawing's bar: a smaller window in the editor's colours, drawn once |
| title bar's title and reading progress | `PathTitle`: the path, then "— zsh", or "— less — 42%" while you read | the top bar's title | which pages are read through, and their paths |
| work view switch | `ViewSwitch`: views in a group, the pressed one in the ink | the work list's switch | the visitor's choice and the first-paint look from the page's attribute |
| work card and work row | `WorkItem`: one item, a row or a card | every item of the work list | the list itself (milestone 4's organism), the name's break before an address's ending, and the two rules in "What a site's own rules outrank" |
| diagram parts | `Chip`, `Flow`, `Tags`, `Legend` | the plugins' flows, the skills' chips, the key under each drawing, the boards' tags | the board and its boxes (milestone 4's organism); the plugins' drawn dots (plan 2's ruling) |
| section link | — | — | all of it (plan 3's ruling) |

---

### Task 1: The screenshot check sees the page's parts at work (portfolio)

**Files:**
- Modify: `tests/visual/shots.ts`, `tests/visual/states.spec.ts`
- Create: the new states' baselines

**Interfaces:**
- Produces: `State.widths?: readonly number[]`, the widths a state is shot at, `STATE_WIDTHS` by default. The title is
  drawn only from 768px, and the work page's cards only from there.
- Produces, the new states, light and dark:
  - `title-reading`: the CV at 1440, scrolled half way. The shot is the top bar, its title "~/cv — less — N%".
  - `title-end`: the CV at 1440, scrolled to the end. The shot is the top bar, its title ending "(END)".
  - `work-row-hover`: the home page, the first work item's name under the pointer. The shot is the item.
  - `work-row-visited`: the home page, once the first item's page was opened and the visitor came back. The shot is
    the item, struck through.
  - `work-card-hover`: the work page at 1440, the first card under the pointer. The shot is the card.
  - `view-switch-hover`: the work page, the view not chosen under the pointer. The shot is the switch.

- [ ] **Step 1: Write the six states and run them**

Run: `npm run build && npx playwright test --config playwright.visual.config.ts tests/visual/states.spec.ts`
Expected: FAIL. Each new state reports that its baseline doesn't exist, and the old ones pass.

- [ ] **Step 2: Write the baselines, then prove each new state holds still**

Run the update for the new states only, then run them 5 times with `--repeat-each 5`.
Expected: all identical.

If an engine won't show `:visited` to a fresh test browser, that state is dropped for that engine with a ruling.

- [ ] **Step 3: Prove they see a change**

Change one colour each state shows (the action colour on hover, the grey of a visited name, the bar's muted title),
run the states, and revert.
Expected: each changed state fails while the change is in, and passes once it is reverted.

- [ ] **Step 4: Commit, pull request, merge**

---

### Task 2: The title bar

**Files:**
- Create: `packages/react/src/TitleBar.tsx`, `TitleBar.module.css`; `packages/astro/src/TitleBar.astro`
- Create: `packages/cases/src/title-bar.ts`
- Modify: the packages' indexes, both twin pages' part lists, `packages/cases/src/frame.css`
- Create: the two stories
- Modify: `test/twins/markup.spec.ts`

**Interfaces:**
- Produces:
  - React `TitleBar({ as = "span", end, className, children }: { as?: "span" | "h2" | "h3" | "h4"; end?: ReactNode; className?: string; children: ReactNode })`.
  - Astro `<TitleBar as class>`: the default slot is the title, the slot `end` what follows it.
- Markup:
  - `<div data-part="title-bar">` holds the Lights atom, then `<{as} data-part="title-bar-title">`, then the end
    content as it is, unwrapped.
  - The title's room is `--title-room`, 5rem by default: the title is never wider than the bar less twice its room.
- The rules: the top bar's (`src/components/Nav.module.css`: `.bar` less its fixed place, background and corners;
  `.lights`; `.title` less its flex) and the drawings' title (`.windowBar > .windowTitle`: its margin, weight and
  ellipsis), each in `:where()`.
- `frame.css`: a title bar's case is drawn the page's width, as the input box's is.
- Cases, all made up:
  - `plain`: "~/notes — zsh".
  - `heading`: as `h3`, "How a draft is kept".
  - `long`: a title longer than any screen.
  - `end`: two words and a link in the `end` slot.
  - `dark`.

- [ ] **Step 1: Write the cases and run the twins**

Run: `npx playwright test test/twins/twins.spec.ts -g "title-bar"`
Expected: FAIL. There is no part to draw.

- [ ] **Step 2: Write `TitleBar` in both frameworks, its frame rule and its stories**

- [ ] **Step 3: Markup tests**

In `markup.spec.ts`, for both frameworks, "the title sits in the middle of the bar, and a long one gives way". Assertions:
- the title's centre is within 1px of the bar's centre;
- the long title's `scrollWidth` is above its `clientWidth`, and its right edge is the room's width from the bar's;
- the title is a heading only when `as` names one.

- [ ] **Step 4: Run lint, typecheck, unit tests and the twins**

Expected: all pass, and every title bar case is byte-equal in Chromium and WebKit.

- [ ] **Step 5: Commit, pull request, merge**

---

### Task 3: The path title, with how far you've read

**Files:**
- Create: `packages/behaviour/src/reading.ts`, `packages/behaviour/test/reading.test.ts`
- Modify: `packages/behaviour/src/index.ts`
- Create: `packages/react/src/PathTitle.tsx`, `PathTitle.module.css`; `packages/astro/src/PathTitle.astro`
- Create: `packages/cases/src/path-title.ts`
- Modify: both twin pages; the Astro twin app gains a tall reading page and router pages with a path title
- Create: the two stories; `test/twins/path-title.spec.ts`

**Interfaces:**
- Produces, from `@tasos/behaviour`:
  - `lessStatus(top: number, view: number, height: number): string | null`, moved from the site as it is: null at
    the top or when the page fits; "(END)" within a pixel of the end; else how far the screen's foot has come, as
    less counts it ("42%", at most 99%).
  - `watchReading(title: Element, show: (status: string | null) => void): () => void`.
    - While `title` is drawn (its own size, from a ResizeObserver, is above 0), it follows the window's scroll and
      size and the body's size. It reads at most once a frame, and calls `show` with `lessStatus`.
    - While `title` isn't drawn, it listens only to its own size.
    - The returned function removes every listener and observer, and cancels a pending frame.
- Produces, the components:
  - React `PathTitle({ path, reading = false, shell = "zsh", pager = "less", className }: { path: string; reading?: boolean; shell?: string; pager?: string; className?: string })`.
  - Astro `<PathTitle path reading shell pager class>`.
- Markup:
  - `<span data-part="path-title" aria-hidden="true">` holds `<span data-part="path-title-path">` and
    `<span data-part="path-title-status">`.
  - The status reads `" — zsh"` (the shell), or `" — less — 42%"` (the pager and the status) while there is a
    status.
  - It is a title, so it is never read aloud: the changing number would only be noise.
  - In Astro, a reading title also carries `data-reading`. Its script attaches `watchReading` to every
    `.tds-path-title[data-reading]` on load and on `astro:page-load`, writing the status's text. On
    `astro:before-swap` it lets go of every one it attached.
- The rules: the top bar's `.title` (its flex), `.path` and `.status`, each in `:where()`.
- Cases, all made up:
  - `zsh`: "~/notes".
  - `long`: a long path, in a frame 24ch wide.
  - `dark`.

- [ ] **Step 1: Move `lessStatus`'s tests, then run them**

Copy the site's `lessStatus` tests (`tests/unit/title-bar.test.ts`) into `reading.test.ts`, assertions unchanged.

Run: `npx vitest run` in `packages/behaviour`
Expected: FAIL. There is no `lessStatus`.

- [ ] **Step 2: Write `lessStatus` and `watchReading`, then run them**

Expected: PASS.

- [ ] **Step 3: Write the cases and the browser tests, then run them**

`path-title.spec.ts`, for both frameworks:
- "while you read, the title says less and how far, then (END), and zsh again at the top": a tall page, scrolled to
  a third, to the end, and back to the top.
- "a page that fits says zsh": a short page, scrolled by a wheel.
- "a title that isn't drawn reads nothing": the title hidden, the page scrolled, then the title shown again.
  Assertions:
  - while hidden, its words don't change, and no scroll listener is added;
  - shown again, it says how far you've read now.
- "Astro: page moves leave one reader": an init script counts the `scroll` listeners added and removed on `window`.
  After three moves with the client router, one is left, and the title on the page says how far you've read.
- "a long path gives way and the words after it stay whole": in the case `long`, the path's `scrollWidth` is above
  its `clientWidth`, and the status's is not.

Run: `npx playwright test test/twins -g "path-title"`
Expected: FAIL. There is no part to draw.

- [ ] **Step 4: Write `PathTitle` in both frameworks, and its stories**

- [ ] **Step 5: Run lint, typecheck, unit tests and the twins**

Expected: all pass, and every path title case is byte-equal in Chromium and WebKit.

- [ ] **Step 6: Commit, pull request, merge**

---

### Task 4: The view switch

**Files:**
- Create: `packages/behaviour/src/view-switch.ts`; modify `packages/behaviour/src/index.ts`
- Create: `packages/react/src/ViewSwitch.tsx`, `ViewSwitch.module.css`; `packages/astro/src/ViewSwitch.astro`
- Create: `packages/cases/src/view-switch.ts`
- Modify: both twin pages; the two stories; create `test/twins/view-switch.spec.ts`

**Interfaces:**
- Produces:
  - `type View = { value: string; label: string }`, from `@tasos/react` and in the Astro component's props.
  - React `ViewSwitch({ views, value, onChange, label = "View", className }: { views: readonly View[]; value: string; onChange?: (value: string) => void; label?: string; className?: string })`.
    It holds no state: the caller passes the view shown.
  - Astro `<ViewSwitch views value label class>`.
  - `attachViewSwitch(group: HTMLElement): () => void`, from `@tasos/behaviour`.
    - A click on a view presses it and lifts the others.
    - The group sends `tds:view`, a bubbling `CustomEvent` whose `detail` is `{ value }`.
    - A group already attached keeps its one set of handlers, as the theme switch does.
- Markup:
  - `<div role="group" aria-label={label} data-part="view-switch">` holds, for each view,
    `<button type="button" aria-pressed data-view={value} data-part="view-switch-view">`.
  - Astro's script attaches every `div.tds-view-switch` on load and on `astro:page-load`.
- The rules: the site's `.views` (its flex and gap only: where it sits is the caller's) and `.view`, each in
  `:where()`.
  - The pressed view is in the ink and underlined, and the others are in the grey.
  - Under the pointer, a view takes the action colour.
- Cases, all made up:
  - `first`: two views, the first shown.
  - `second`: the second shown.
  - `three`: three views ("Day", "Week", "Month").
  - `dark`.

- [ ] **Step 1: Write the cases and the browser tests, then run them**

`view-switch.spec.ts`, for both frameworks:
- "a click presses the view and tells the page": React through a probe that keeps the value; Astro through
  `tds:view`.
- "the keyboard presses a view": Tab to it, then Space, then Enter on the other.
- "two switches keep to themselves".
- "Astro: a switch the router brings works".

Run: `npx playwright test test/twins -g "view-switch"`
Expected: FAIL.

- [ ] **Step 2: Write `attachViewSwitch` and `ViewSwitch` in both frameworks, and the stories**

- [ ] **Step 3: Run lint, typecheck, unit tests and the twins**

Expected: all pass, and every case is byte-equal.

- [ ] **Step 4: Commit, pull request, merge**

---

### Task 5: The work item: a row or a card

**Files:**
- Modify: `packages/cases/src/case.ts`, `packages/cases/src/index.ts`, `packages/cases/src/frame.css`
- Modify: `packages/tokens/src/index.ts` (the work type's name)
- Create: `packages/react/src/WorkItem.tsx`, `WorkItem.module.css`; `packages/astro/src/WorkItem.astro`
- Create: `packages/cases/src/work-item.ts`
- Modify: both twin pages and both Storybooks' case drawing; create the two stories
- Modify: `test/twins/markup.spec.ts`

**Interfaces:**
- Produces, from `@tasos/cases`:
  - `Case.around?: Readonly<Record<string, string>>`: attributes on the element the case is drawn in.
  - `listParts: readonly Part[]`: the parts whose root is a list item, drawn inside `<ul role="list">` instead of
    the case's `<div>`. Today this is `["work-item"]`.
- Produces, from `@tasos/tokens`: `type WorkType = keyof Tokens["kind"]`, unless the package already names the type.
- Produces, the components:
  - React `WorkItem<C extends ElementType = "a">({ number, symbol, href, types, did, link, className, children }: { number: number; symbol: string; href: string; types: readonly WorkType[]; did?: ReactNode; link?: C; className?: string; children: ReactNode })`.
    `link` draws the name's anchor: "a" by default, or a router's link, which gets `href`, its class, its
    `data-part` and the name.
  - Astro `<WorkItem number symbol href types class>`: the default slot is the name, and the slot `did` is what was
    done.
- Markup, in the order the site's tests read it:
  - `<li data-part="work-item" data-kind={types[0]}>`;
  - `<span data-part="work-item-number" aria-hidden="true">`;
  - `<span data-part="work-item-symbol" aria-hidden="true">`;
  - `<a data-part="work-item-name" href>`;
  - `<p data-part="work-item-tags">`: each type as `<span data-type={type}>{type}</span>` and a real space after it,
    then `<span data-part="work-item-did">`.
  - The type's colour and the symbol's (`--kind`) come from the tokens' stylesheet, as now.
- Looks:
  - **The row,** by default.
  - **The card,** inside any element with `data-work-view="cards"`.
- The rules: the site's `.item`, `.number`, `.symbol`, `.name` and its states, `.tags`, `.type` and `.did`; the
  row's rules (the dashed rule between items, the half line above and below); the card's rules; the phone widths.
  Each is in `:where()`.
  - The card's rules come after the row's, so the card's border and padding replace the row's.
  - The list (its grid, gaps and columns) stays the caller's.
- `frame.css`: a card is drawn 168px wide.
- Cases, all made up:
  - `row`: number 1, symbol "Nt", the name "notes.example", types product and website, and what was done.
  - `row-long`: what was done runs to two lines.
  - `card`: the same item, around `data-work-view="cards"`.
  - `card-long-name`: an unbroken 28-letter name, in a card 120px wide.
  - `row-dark`.
  - `card-dark`.

- [ ] **Step 1: Write the cases and the markup tests, then run them**

In `markup.spec.ts`, for both frameworks:
- "the number and the symbol are for the eye; the name links; the types are written out". Assertions:
  - the item's accessible text is its name, types and what was done;
  - its link's name is the name.
- "a card is square, and the whole card opens the item": the card's width equals its height, and a click near a
  corner follows its link.
- "a visited item is struck through". Steps and assertions:
  - The name links to a fragment of the page.
  - Screenshot the name, follow the link, then screenshot it again.
  - The two shots differ.
  - React's and Astro's second shots are byte-equal.

Run: `npx playwright test test/twins -g "work-item"`
Expected: FAIL.

- [ ] **Step 2: Write `around` and `listParts` in both twin pages and both Storybooks**

- [ ] **Step 3: Write `WorkItem` in both frameworks, its frame rule and its stories**

- [ ] **Step 4: Run lint, typecheck, unit tests and the twins**

Expected: all pass, and every case is byte-equal. `card-long-name` breaks inside its square.

- [ ] **Step 5: Commit, pull request, merge**

---

### Task 6: The diagram parts: chip, flow, tags and key

**Files:**
- Modify: `packages/tokens/src/tokens.ts`, `packages/tokens/src/index.ts`, the tokens' tests
- Create, in each framework: `Chip`, `Flow`, `Tags` and `Legend`, each with its stylesheet in React
- Create: `packages/cases/src/chip.ts`, `flow.ts`, `tags.ts`, `legend.ts`
- Modify: both twin pages; create the eight stories; modify `test/twins/markup.spec.ts`

**Interfaces:**
- Produces, from `@tasos/tokens`:
  - The diagram's small type, written into `tokens.css`:
    - `--diagram-label-size: 11px` and `--diagram-label-line: 16px`: tags, kinds, labels and lane names.
    - `--diagram-chip-line: 20px`.
  - `type DiagramFill = "step" | "person" | "focus" | "outcome"`: who acts, drawn as a box's fill. It is not the
    colour `Tone`.
- Produces, the components:
  - React `Chip({ kind, fill = "step", className, children }: { kind: string; fill?: DiagramFill; className?: string; children: ReactNode })`.
    `<span data-part="chip" data-fill={fill}>` holds `<span data-part="chip-kind">{kind}</span>`, a space and the
    name. The kind is read aloud but not drawn.
  - React `Flow({ steps, join = "flow", className }: { steps: readonly { name: string; kind: string; fill?: DiagramFill }[]; join?: "flow" | "logged"; className?: string })`.
    `<ol data-part="flow" data-join={join}>` holds a chip in each item, with an arrow before each step after the
    first.
  - React `Tags({ items, className }: { items: readonly string[]; className?: string })`.
    `<ul role="list" data-part="tags">` holds one item per tag.
  - React `Legend({ items, label = "Key", className }: { items: readonly LegendItem[]; label?: string; className?: string })`, where
    `type LegendItem = { mark: DiagramFill | "flow" | "logged" | "both"; text: string } | { mark: "tag"; tag: string; text: string }`.
    `<ul role="list" aria-label={label} data-part="legend">` holds, per item, its mark and `<span>{text}</span>`.
    - The marks are hidden from screen readers: a swatch for a fill, a short line for a line, the grey lights and
      the word for a tag.
    - Hiding the key where the board isn't drawn stays the caller's.
  - Astro: `<Chip kind fill class>` with the name in the default slot, `<Flow steps join class>`, `<Tags items class>`
    and `<Legend items label class>`.
- The rules: from `src/components/drawings/diagram.module.css`, each in `:where()`:
  - the fills, for the chip and the swatch;
  - `.tags`;
  - the chip and its hidden kind;
  - `.flow` with its arrows;
  - the key, its swatch, its lines and its tag.

  Each 11px, 16px and 20px becomes the new tokens.
- Cases, all made up:
  - **chip:** `step`, `person`, `focus`, `outcome`, `dark`.
  - **flow:** `flow` (three steps), `logged`, `wraps` (six steps, in a frame 320px wide).
  - **tags:** `plain` ("Editor", "Mail", "Sheet").
  - **legend:** `all` (every mark), `dark`.

- [ ] **Step 1: The tokens' test for the new values, then run it**

"the diagram's small type is written as tokens":

```ts
expect(css).toContain("--diagram-label-size:11px;");
expect(css).toContain("--diagram-label-line:16px;");
expect(css).toContain("--diagram-chip-line:20px;");
```

Run: `npx vitest run` in `packages/tokens`
Expected: FAIL.

- [ ] **Step 2: Write the tokens, then run them**

Expected: PASS.

- [ ] **Step 3: Write the cases and the markup tests, then run them**

In `markup.spec.ts`, for both frameworks:
- "a chip's kind is read with its name, and isn't drawn": the chip's accessible text is "kind name", and the kind's
  box is 1px.
- "the key names each mark, and screen readers skip the marks": the key's list is named by `label`, and each item's
  accessible text is only its words (the tag's word included).

Run: `npx playwright test test/twins -g "chip|flow|tags|legend"`
Expected: FAIL.

- [ ] **Step 4: Write the four parts in both frameworks, and their stories**

- [ ] **Step 5: Run lint, typecheck, unit tests and the twins**

Expected: all pass, and every case is byte-equal.

- [ ] **Step 6: Commit, pull request, merge**

---

### Task 7: Release v0.5.0

**Files:**
- Modify: every workspace's `package.json` (0.5.0) and the lock
- Modify: `README.md`. Its molecules section gains the page's molecules: their slots and data in React and Astro, the
  work item's two looks and the attribute that chooses the card, and the path title's reading. The install lines move
  to v0.5.0.
- Create: `docs/release-notes/v0.5.0.md`

- [ ] **Step 1: The release check names the tag before the versions change**

Run: `node scripts/release-rules.mjs v0.5.0`
Expected: FAIL. The packages carry 0.4.2.

- [ ] **Step 2: Versions, README, notes. Then run the full suite, the release rules for v0.5.0 and the smoke check**

Expected: all pass.

- [ ] **Step 3: Pull request, merge, then release**

1. Tag `v0.5.0` on the merge commit, and push only the tag.
2. The release has five tarballs.
3. A stranger's install from the v0.5.0 addresses, into an empty folder, takes every `@tasos` package from them.
4. Pages rebuilds, and the Storybooks show the page's molecules.

---

### Task 8: The site wears the page's molecules (portfolio), and goes live

**Files:**
- Modify: `package.json` and the lock: `@tasos/tokens`, `@tasos/behaviour` and `@tasos/react` at v0.5.0
- Modify: `src/components/Nav.tsx` and `Nav.module.css`. The bar is a `TitleBar` holding a `PathTitle`. The bar
  keeps its fixed place, background and corners. It keeps its title's room, now set as `--title-room` from
  `--menu-chars`, and its phone rules.
- Delete: `src/components/TitlePath.tsx`
- Modify: `src/lib/title-bar.ts`. It keeps `shellPath` and `reads`; `lessStatus` comes from the package.
- Modify: `src/components/WorkViewSwitch.tsx`. It draws a `ViewSwitch` and keeps the site's store. It keeps the
  first-paint rules that draw the choice from the page's attribute, and where the switch sits.
- Modify: `src/components/WorkList.tsx` and `WorkList.module.css`. Each item is a `WorkItem`, and the list's own
  layout stays. Two site rules stay, because the site's rules for elements outrank the item's:
  - the name's underline under the pointer (`a:hover` drops it);
  - no ring on a card's name (`:focus-visible` draws one), as the card's outline is its ring.
- Modify: `src/components/IntentLink.tsx`. It splits into the link that loads its page on intent, and the Link atom
  over it. The work item takes the first as its `link`.
- Modify: `src/components/drawings/Diagram.tsx`, `diagram.module.css`, `PluginPanel.tsx`, `SkillsTerminal.tsx` and
  `IssueCard.tsx`:
  - the bars become `TitleBar` with an `h3`;
  - the chips, flows, tags and key come from the package. The legend's items are made from the drawing's spec,
    here.
  - The board keeps its boxes, and its 11px and 16px become the new tokens.
- Modify: `src/app/design-system/page.tsx` and `page.module.css`: the window sample is a `TitleBar`.
- Modify, tests whose imports or selectors change:
  - `tests/unit/title-bar.test.ts` loses `lessStatus`'s tests, which moved.
  - The type scan's token list gains the diagram's three. The tokens' golden gains their three lines, and nothing
    else.
  - The e2e tests that read the bar's children, the path's `data-path`, the chips' `data-part="box"` and `kind`, and
    the drawings' tones on chips are re-pointed to the parts' `data-part` and `data-fill`, their assertions kept.

**Interfaces:**
- Consumes: Tasks 2 to 6's components and behaviour, from the v0.5.0 release.

- [ ] **Step 1: Record the counts on main**

Count the unit and browser tests, and the screenshots.

- [ ] **Step 2: Install v0.5.0, switch each part, and remove the site's copies**

- [ ] **Step 3: Run lint, typecheck, unit tests, the build, the browser tests and the full screenshot check**

Expected:
- every screenshot identical, Task 1's included;
- the browser tests pass, with only re-pointed selectors;
- the counts differ only by the moved unit tests, recorded.

- [ ] **Step 4: Pull request, merge, and put the merged commit live**

1. Check every page live in Chromium and WebKit, light and dark: the bar's title reads on the CV, the switch turns
   the work, a card opens its page, and a drawing's key shows on a wide screen.
2. Tag the deploy.

---

## After the plan

- The whole plan is reviewed by a fresh reviewer. Its important findings are fixed test-first.
- The progress report marks milestone 3 done.
- Then milestone 4: the organisms.
