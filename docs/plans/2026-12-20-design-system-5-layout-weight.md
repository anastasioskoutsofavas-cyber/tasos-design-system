# Layout under a page's resets: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every part's layout rules weigh two element names, so a page's reset for an element (Bootstrap's Reboot, normalize.css) no longer moves a part, while any class still wins and every look stays weightless.

**Architecture:** Each rule that sets layout is split from its looks. The layout half's selector is today's weightless `:where(…)` followed by `:not(tds-layout tds-layout)`: one negation holding two element names, so it weighs exactly two element names and matches every element. The look half stays `:where(…)`. The two property lists live in `test/twins/css.ts`, and the weight test holds every part, in React and Astro, to them. A new browser test draws every case with and without each reset, loaded before and after the parts' styles, and compares every element's box.

**Tech Stack:** CSS Modules (React), global `tds-` styles (Astro), Vitest, Playwright (Chromium, WebKit), Bootstrap's Reboot and normalize.css as pinned dev dependencies.

**Spec:** `docs/design-system.md`, and the owner's answer to the report's question 5 (20 Dec 2026): layout rules (spacing, alignment, what sits beside what) get the weight of two element names, still below any class; looks stay weightless; a test draws every part under Bootstrap's and normalize's resets; the site's screenshots must not change; its own release after the page molecules.

## Global Constraints

- The weight: `:not(tds-layout tds-layout)`, written straight after the rule's `:where(…)` and before any pseudo-element (`:where(.a):not(tds-layout tds-layout)::before`). Checked: Lightning CSS, esbuild and cssnano-simple keep it as written; in Chromium and WebKit it beats `p`, ties `div p` (the later rule wins) and loses to any class or attribute.
- Layout is whatever can move a box or change its size, the text's face and size included: display, position and insets, float and clear, sizes, box sizing, margins, paddings, gaps, flex and grid, alignment (`align-*`, `justify-*`, `place-*`, `text-align`, `vertical-align`), overflow, `white-space`, `overflow-wrap`, `word-break`, `text-indent`, list markers, `font` and its parts (`font-family`, `font-size`, `font-weight`, `font-style`, `line-height`), `letter-spacing`, `word-spacing`, `text-transform`, `content`, `field-sizing`, `appearance`, and the borders' widths and styles.
- Looks are whatever is only painted, and how the pointer and keyboard meet a part: colours and backgrounds, borders' colours and corners, outlines, shadows, text decoration and its offset, `text-overflow`, opacity, visibility, transforms, `filter`, `clip-path`, SVG fills and strokes, animations and transitions, `z-index`, `cursor`, `pointer-events`, `user-select`, `resize`, `caret-color`, and custom properties (`--…`).
- No rule holds both kinds. A shorthand that sets both (`border`, `border-top`, `border-block`, …) is written as its longhands.
- The visited work item's rule stays as it is: a look, and the one rule that weighs a class.
- Nothing the parts draw changes on their own pages: every case, in both twins and both engines, is the same picture before and after.
- Code is written by hand at 120 columns; the repo has no Prettier.
- Tests use made-up content; the design repo ships no portrait data or portfolio content.
- Release `v0.6.0`: five packages (the cases stay private).

## Review Focus

- A caller's class for a layout property still wins over a part's layout rule, in both frameworks: the caller test's cursor width (a class) must keep passing.
- A part's own state rule that changes layout (hover, focus, a card inside `data-work-view="cards"`, a phone's `@media`) still applies after the split: every layout rule weighs the same, so their order decides as before; the twins' pictures before and after are the proof.
- A border shorthand split into longhands keeps a later colour rule working (the card's border turns the action colour under the pointer).
- The site's build keeps the weight: the built site CSS holds as many `:not(tds-layout tds-layout)` as the package's stylesheets do.
- A reset loaded after the parts' styles (Next can put a package's CSS either side of the page's): the reset test loads each reset both first and last.

---

### Task 1: The two lists and the weight test

**Files:**
- Modify: `test/twins/css.ts`
- Modify: `test/twins/where.test.ts`

**Interfaces:**
- Produces: `LAYOUT_WEIGHT = ":not(tds-layout tds-layout)"`; `type Rule = { selectors: string[]; properties: string[] }`; `rules(css: string): Rule[]` (every style rule's selectors and the names of the properties it sets, `@media` included, `@keyframes` steps not); `kind(property: string): "layout" | "look" | "mixed" | undefined`; `weighsTwoElements(selector: string): boolean` (a weightless selector, then `LAYOUT_WEIGHT`, then at most one pseudo-element).

- [ ] **Step 1: Write the helper tests in `where.test.ts`**

```ts
expect(rules(":where(.a) { color: red; margin: 0 } @media (x) { :where(.b) { gap: 1ch } } @keyframes k { 50% { opacity: 0 } }"))
  .toEqual([{ selectors: [":where(.a)"], properties: ["color", "margin"] }, { selectors: [":where(.b)"], properties: ["gap"] }]);
expect(kind("padding-inline-start")).toBe("layout");
expect(kind("border-top-width")).toBe("layout");
expect(kind("border-color")).toBe("look");
expect(kind("border-radius")).toBe("look");
expect(kind("border-top")).toBe("mixed");
expect(kind("--kind")).toBe("look");
expect(kind("font-family")).toBe("layout");
expect(kind("z-index")).toBe("look");
expect(kind("made-up")).toBeUndefined();
expect(weighsTwoElements(":where(.a):not(tds-layout tds-layout)")).toBe(true);
expect(weighsTwoElements(":where(.a):not(tds-layout tds-layout)::before")).toBe(true);
expect(weighsTwoElements(":where(.a)")).toBe(false);
expect(weighsTwoElements(":where(.a):not(tds-layout)")).toBe(false);
expect(weighsTwoElements(".a:not(tds-layout tds-layout)")).toBe(false);
expect(weighsTwoElements(":where(.a)::before:not(tds-layout tds-layout)")).toBe(false);
```

- [ ] **Step 2: Replace "every component's own rule weighs nothing" with three checks over every React module and Astro style**

  1. "names every property it sets as layout or a look": `properties.filter((p) => kind(p) === undefined)` is `[]`; `filter(kind === "mixed")` is `[]`.
  2. "never sets layout and looks in one rule": no rule has both kinds.
  3. "weighs two element names where it sets layout, and nothing where it sets looks": a layout rule's selectors all pass `weighsTwoElements`; a look rule's pass `weightless` or `onlyItsVisit`.

- [ ] **Step 3: Run it and watch every part fail checks 2 and 3**

Run: `npx vitest run test/twins/where.test.ts`
Expected: the helper tests pass after Step 4; checks 2 and 3 fail for every part; check 1 fails only on a shorthand that spans both kinds.

- [ ] **Step 4: Implement `rules`, `kind`, `weighsTwoElements` and the two lists in `css.ts`**

`kind` reads the borders by pattern: `border(-(top|right|bottom|left|block|inline)(-(start|end))?)?` alone is `mixed`, with `-width`/`-style` it is layout, with `-color` a look; any `*-radius` is a look; `--…` is a look. The lists hold every other property the parts set today and nothing speculative.

- [ ] **Step 5: Run the helper tests**

Run: `npx vitest run test/twins/where.test.ts -t "reading a stylesheet"`
Expected: PASS.

- [ ] **Step 6: Commit** ("The weight test tells layout from looks")

### Task 2: The atoms' layout weighs two element names

**Files:** every atom's `packages/react/src/<Atom>.module.css` and `packages/astro/src/<Atom>.astro`: Chip, Cursor, Flow, Glyph, Key, Legend, Lights, Link, Tags, TextField, ThemeSwitch.

- [ ] **Step 1: Before touching a rule, take every case's picture in both twins and both engines on this branch's base** (a throwaway spec, not committed, reusing `shoot` from `test/twins/helpers.ts`, writing to a folder outside the repo).
- [ ] **Step 2: Split each rule**: the layout properties into `<selector>:not(tds-layout tds-layout) { … }` straight before the look half `<selector> { … }`, in the rule's place, comments kept with the rule; border shorthands as longhands.
- [ ] **Step 3: Run the weight test for the atoms**

Run: `npx vitest run test/twins/where.test.ts -t "Chip|Cursor|Flow|Glyph|Key|Legend|Lights|Link|Tags|TextField|ThemeSwitch"`
Expected: PASS.

- [ ] **Step 4: Build, then every browser test, then the throwaway spec's comparison**

Run: `npm run build && npx playwright test`, then the throwaway comparison.
Expected: all pass; every atom case's picture identical to Step 1's.

- [ ] **Step 5: Commit** ("The atoms' layout weighs two element names")

### Task 3: The molecules' layout weighs two element names

**Files:** Message, Result, Status, StatusLine, InputBox, QuestionPicker, PathTitle, TitleBar, ViewSwitch, WorkItem, in both twins.

Steps as Task 2, for these ten. The work item's card border becomes `border-width: 1px; border-style: solid` (layout) and `border-color: var(--color-ink-25)` (look), so the look rule after it still turns it the action colour under the pointer.

Run: `npx vitest run test/twins/where.test.ts` → PASS (every part); `npm run build && npx playwright test` → all pass; the throwaway comparison → every case identical.

Commit ("The molecules' layout weighs two element names").

### Task 4: Every part under Bootstrap's and normalize's resets

**Files:**
- Modify: `package.json` (devDependencies `bootstrap` and `normalize.css`, exact versions)
- Create: `test/twins/resets.spec.ts`
- Modify: `test/twins/helpers.ts` (`prepare(page, url, id, c)`: opens a case and puts its part in its state; `shoot` calls it)
- Modify: the parts the new test finds leaning on a browser default a reset changes
- Modify: `packages/react/test/page/site.css`, `packages/astro/test/app/src/pages/site.astro`, `test/twins/caller.spec.ts`

**Interfaces:**
- Consumes: `prepare` and the cases from `@tasos/cases`.
- Produces: `boxes(page, id): Promise<string[]>`: one line per element inside the case's frame, its tag, `data-part` and box relative to the frame's, to a quarter pixel.

- [ ] **Step 1: Write `resets.spec.ts`**: one test per case, "`<id>`: neither reset moves anything". In each twin: draw the case without a reset and keep its boxes and the frame's inherited type (`font-family`, `font-size`, `line-height`, `letter-spacing`, `word-spacing`); then for each of Reboot (`bootstrap/dist/css/bootstrap-reboot.css`) and normalize (`normalize.css/normalize.css`), loaded first (inserted straight after `<head>` by routing the page) and last (added after the page has loaded), draw it again with the frame's type set inline as before (the page's own type is the page's business, not the parts'), and expect the same boxes.
- [ ] **Step 2: Add a site's layout rule for an element to both site pages**: `kbd { padding: 9px; margin: 9px }`; the caller test expects the key's padding and margin to be what it draws on its own case page, while the colour test keeps passing (looks stay the site's).
- [ ] **Step 3: Run both and read every failure**

Run: `npm run build && npx playwright test test/twins/resets.spec.ts test/twins/caller.spec.ts`
Expected: FAIL only where a part leans on a browser default a reset changes (a list's padding, a heading's or a field's line height, a key's face, a box's sizing); each failure names the case and element.

- [ ] **Step 4: For each, state the property in the part's layout rule, with the value it draws today without a reset** (read on its case page), in both twins.
- [ ] **Step 5: Run the weight test, every browser test and the throwaway comparison**

Expected: all pass; every case's picture identical to Task 2's Step 1.

- [ ] **Step 6: Commit** ("Every part keeps its layout under Bootstrap's and normalize's resets")

### Task 5: Docs and release v0.6.0

**Files:** `README.md` ("Styling a part from outside"), `docs/release-notes/v0.6.0.md`, every `packages/*/package.json` and the lock's workspace entries, the README's install lines.

- [ ] **Step 1:** README: layout rules weigh two element names (a reset's rule for an element no longer moves a part; any class, and any rule with an attribute, still wins; a rule with two element names ties and the later wins); looks weigh nothing (a reset's link colour or square buttons still reach a part: give it your class); the visited rule as today. The paragraph advising to load the parts after a reset goes.
- [ ] **Step 2:** Release notes and version bump to 0.6.0; `node scripts/release-rules.mjs v0.6.0` passes; `npm run lint`, `npm run typecheck`, `npm test`, `npx playwright test` pass.
- [ ] **Step 3:** Issue, pull request, checks, merge commit; annotated tag `v0.6.0` on the merge; the release workflow attaches five tarballs.

### Task 6: The site takes v0.6.0 with its screenshots unchanged

**Files (portfolio):** `package.json`, `package-lock.json`; a site class rule only where a shot changes.

- [ ] **Step 1:** On the site's held visited-line branch, install the v0.6.0 tarballs; build.
- [ ] **Step 2:** The built CSS holds as many `:not(tds-layout tds-layout)` selectors as the package's React stylesheets.
- [ ] **Step 3:** Unit, browser and screenshot runs, the screenshots against the live baselines with the visited line's six dark pictures in place: every shot identical. A shot that changes because a site rule for an element now loses is put back with a site class rule, never by lowering the package's weight.
- [ ] **Step 4:** Commit. The pull request and deploy wait with the visited line for its look in Safari.
