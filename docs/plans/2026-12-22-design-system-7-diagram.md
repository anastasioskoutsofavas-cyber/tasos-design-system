# Design system, plan 7: the diagram — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the case-study diagram (the full board, and the small sketch of it) by hand in React and in Astro, with
the same pixels in both. Its layout engine goes in a new framework-free package that both share. Add the motion
tokens. Release v0.8.0, then switch the live site's drawings to it with nothing changed to the eye.

**Architecture:**
- **A new package, `@tasos/diagram`.** It holds the engine the site keeps in `src/lib/diagram.ts`:
  - the types (`Kind`, `Join`, `Tone`, `Side`, `Step`, `Line`, `DiagramSpec`, `Layout`, `Route`, `Note`);
  - `KIND_WORDS` and the constants;
  - `minBoxWidth`, `tone`, `subLines`, `hasTags`, `layout`, `route`, `labelSize`, `labelBox`, `joins`, `notes`,
    `checkRules`;
  - `keyOf`, which today sits in the site's `Diagram.tsx` and returns the key's items as data.

  It reads `@tasos/tokens` and has no React, no Astro and no CSS. Plan 6 settled why it needs a package of its own:
  the Astro package ships only `.astro` files. Being a public workspace, the release check and the release job pick
  it up unasked.
- **The organisms:** `Diagram` and `DiagramMini` in `@tasos/react`; `Diagram.astro` and `DiagramMini.astro` in
  `@tasos/astro`. Both read the engine. They hold `TitleBar`, `Tags` and `Legend` as they are, and never restyle
  them.
- **A drawing is data.** The spec is one prop. Its words are its data: the title, the steps, the labels, the frame,
  the lanes and the caption. The site's own drawings (`src/content/diagrams.ts`) stay the site's.
- **The motion tokens,** which `tokens.ts` has reserved since v0.1:
  - `motion: { page: 240, ease: "cubic-bezier(0.2, 0, 0, 1)" }`;
  - written as `--motion-page` and `--motion-ease`;
  - `--motion-page` is `0ms` under `prefers-reduced-motion: reduce`.

  The site's page fade (its ticket TAS-72) reads them later. Nothing in this system animates yet.
- **The two leftovers once meant for this plan's first PR** (TAS-7) were fixed in plan 6: the view switch's tests wait
  for the switch (commit 1aa23e5), and `caller.tsx`'s comment is correct.

**Tech Stack:** as plan 6.
- React 19.3.1, Astro 7.5.2, TypeScript 5.9, Vite 8.4.4, Vitest 5, Playwright 1.66 (Chromium, WebKit).
- Storybook 11.0.7.
- The portfolio: Next 16.5.2.

**Spec:** [docs/design-system.md](../design-system.md), milestone 4 ("Organisms, the same way"), the first sort's
"diagram" organism and "diagram parts", and goal 1's motion tokens.

## Global Constraints

- **Plans 3 to 6 hold:**
  - every root carries `data-part="<part>"`, and each named part `data-part="<part>-<name>"`;
  - `className` in React, `class` in Astro;
  - content as children and named slots, data as props;
  - cases use made-up content only;
  - one build or browser run at a time.
- **The weights of v0.6.0:**
  - a layout rule is `:where(…):not(tds-layout tds-layout)`;
  - a look is a bare `:where(…)`;
  - no rule sets both;
  - a border is written as longhands.
- **An organism doesn't restyle a part it holds.** No rule of the diagram names another part's `data-part` or class.
  Plan 6's rule: an organism's rules select its own classes, never a `data-part`.
- **State stays in attributes,** as the site draws it today: `data-tone`, `data-kind`, `data-side`, `data-place`,
  `data-join`, `data-out`, `data-both`, `data-framed`, `data-lanes`, `data-tags`, `data-outer`.
- **No script.** The diagram draws on a server; the Astro twins ship no `<script>`.
- **The engine's numbers come from `tokens.diagram`,** as they do in the site today. No new number is invented.
- **What stays the site's:**
  - the drawings' data and their tests ("the site's diagrams" block of its `diagram.test.ts`);
  - the case-study page round a drawing;
  - the other drawings that only use parts (the skills terminal, the plugin panel, the issue card);
  - the `.drawing` and `.caption` rules those other drawings share.
- **The site's screenshots stay identical,** in both engines, at every width, light and dark.

## Review Focus

1. **A board in less room than `tokens.diagram.width`, as on a phone.**
   - Expected: the steps stack into one column, nothing runs past the page, and no horizontal scroll.
   - *Test: Task 3, the case `stacked` and "with less room than the board, the steps stack".*
2. **A step with tools and a detail.**
   - Expected: the box reads kind, tools, name and detail. The sub lines are drawn but hidden from assistive tech, as
     today.
   - *Test: Task 3, "a box reads its kind, tools, name and detail, and hides its sub lines when it has a detail".*
3. **A line that goes both ways.**
   - Expected:
     - on the board: an arrowhead at each end;
     - in the stack: the back tip;
     - in the key: "Both ways", once.
   - *Test: Task 2 (`keyOf`) and Task 3, the case `lanes`.*
4. **Two steps with the same name.**
   - Expected: `checkRules` names the clash. The parts key their steps by index, so nothing is dropped meanwhile.
   - *Test: Task 2, "names two steps with the same name".*
5. **A spec with no lanes, no frame and no caption.**
   - Expected: no lane column, no frame label, no empty caption paragraph.
   - *Test: Task 3, the case `plain` and "a plain board draws no lanes, frame or caption".*

---

## The organisms

| Organism (spec) | React / Astro | The site switches | Stays the site's own |
| --- | --- | --- | --- |
| diagram | `Diagram`: the window (title bar as the heading), the board (wires, lanes, steps, notes), the key and the caption, from a `DiagramSpec` | the case studies' drawings and the style guide's sample | the drawings' data, the page round them, the shared `.drawing` frame of other drawings |
| diagram, small | `DiagramMini`: the same boxes and lines as an SVG, names only | the home page's card sketch | the card round it |

---

### Task 1: The motion tokens

**Files:**
- Modify: `packages/tokens/src/tokens.ts`, `packages/tokens/src/css.ts`, `packages/tokens/test/tokens.test.ts`

**Interfaces:**
- Produces:
  - `tokens.motion = { page: 240, ease: "cubic-bezier(0.2, 0, 0, 1)" }`;
  - `tokensToCss` writes `--motion-page:240ms;--motion-ease:cubic-bezier(0.2, 0, 0, 1);` on `:root`, and then
    `@media (prefers-reduced-motion:reduce){:root{--motion-page:0ms;}}`.
- The doc comment: "How long the move from one page to the next takes, and its easing. Reduced motion sets every
  duration here to 0, so they switch off as one."

- [ ] **Step 1: The tests (already written on this branch), run them**

- "times the move between pages: one duration in ms and one easing, the only motion values";
- "writes motion as custom properties, every duration 0ms under reduced motion".

Run: `npm test --workspace packages/tokens`
Expected: FAIL. `motion` is `{}`.

- [ ] **Step 2: Add the values and the CSS**

- [ ] **Step 3: Run the tokens tests, the typecheck and the twins**

Expected: PASS, and every existing case still byte-equal. No part reads motion yet.

- [ ] **Step 4: Commit**

---

### Task 2: `@tasos/diagram`, the engine

**Files:**
- Create: `packages/diagram/{package.json, tsconfig.json, tsconfig.build.json, vitest.config.ts, LICENSE}`, modelled
  on `packages/behaviour`.
- Create: `packages/diagram/src/index.ts`, `packages/diagram/src/diagram.ts`, `packages/diagram/test/diagram.test.ts`
- Modify: the root `package.json` (workspaces, after `packages/behaviour`), `package-lock.json`, `tsconfig.json`
  references if the others are listed there.

**Interfaces:**
- Consumes: `tokens` from `@tasos/tokens`.
- Produces: every export the site's `src/lib/diagram.ts` has, with the same names and types, plus:
  - `type KeyItem = { mark: Tone | "tag" | "flow" | "logged" | "both"; text: string; tag?: string }`;
  - `keyOf(spec: Pick<DiagramSpec, "steps" | "lines" | "logged">): KeyItem[]`, which the site's `Diagram.tsx` holds
    today, as it is. Its items fit `Legend`'s `items`.
- `checkRules` gains one rule: "two steps named <name>".

- [ ] **Step 1: Move the engine's tests**

1. Copy the site's `tests/unit/diagram.test.ts` blocks `tone`, `layout`, `route`, `labelBox`, `checkRules` and
   `minBoxWidth` as they are. Leave out "the site's diagrams".
2. Add:
   - "the key lists only what a drawing uses, in the key's order";
   - "the key names the focus by its step's name";
   - "the key says Both ways once, for any number of lines both ways";
   - "names two steps with the same name".

Run: `npm test --workspace packages/diagram`
Expected: FAIL, because the package has no source.

- [ ] **Step 2: Move the source**

- Copy `src/lib/diagram.ts` as it is, importing `tokens` from `@tasos/tokens` (the site's `@/tokens/tokens` is a
  copy of it).
- Add `keyOf` and the clash rule.
- `index.ts` re-exports everything.
- The package's description: "The diagram language of tasos-design-system as data and geometry: lanes, boxes, lines
  and their words, with no framework."

- [ ] **Step 3: Run the package's tests, the typecheck, lint, and `node scripts/release-rules.mjs` (it now packs one
  more)**

Expected: all pass.

- [ ] **Step 4: Commit**

---

### Task 3: `Diagram` and `DiagramMini`, in React and Astro

**Files:**
- Create: `packages/react/src/Diagram.tsx`, `Diagram.module.css`, `DiagramMini.tsx`; `packages/astro/src/Diagram.astro`,
  `DiagramMini.astro`.
- Create: `packages/cases/src/diagram.ts`, `diagram-mini.ts`; the four stories.
- Modify:
  - `packages/react/src/index.ts`, `packages/cases/src/index.ts`;
  - both twin pages' `parts`, `packages/cases/frame.css`;
  - `test/twins/markup.spec.ts`, `test/twins/resets.spec.ts` (the phone list);
  - `packages/react/package.json` and `packages/astro/package.json` (depend on `@tasos/diagram`).

**Interfaces:**
- Consumes: `@tasos/diagram`; `TitleBar` (`as`), `Tags`, `Legend` (v0.7.1).
- Produces, React:
  - `Diagram({ spec, heading = "h3", className, ...rest }: DiagramProps)`, where
    `DiagramProps = { spec: DiagramSpec; heading?: "h2" | "h3" | "h4"; className?: string } &
    Omit<ComponentProps<"figure">, "children">`;
  - `DiagramMini({ spec, className, ...rest })` on an `<svg>`.
- Produces, Astro: `<Diagram spec heading class>` and `<DiagramMini spec class>`. Other attributes go on the root.
- Markup: the site's `Diagram.tsx` and `DiagramMini`, element for element, with these changes:
  - the root `<figure data-part="diagram" data-drawing={spec.name}>`;
  - the named parts:
    - `diagram-window`, `diagram-frame`, `diagram-board`, `diagram-wires`, `diagram-lane`, `diagram-steps`,
      `diagram-step`;
    - `diagram-box`, `diagram-kind`, `diagram-name`, `diagram-sub`, `diagram-detail`;
    - `diagram-label` and `diagram-note`, which today are `data-part="label"` and `"note"`;
    - `diagram-from`, `diagram-caption`;
  - steps keyed by index;
  - the caption is a `<p>` only when the spec has one;
  - `DiagramMini`'s root is `<svg data-part="diagram-mini" aria-hidden="true">`.
- Rules: the site's `diagram.module.css`, and from `drawings.module.css` only the `.caption` rule the diagram uses.
  Each rule is sorted into layout or look by plan 5's table (`test/twins/css.ts`). `@container`/`@media` blocks keep
  their bounds.
- **Cases**, all made up (a note-taking flow: "Writer", "Draft", "Check", "Notes", tools "Editor" and "Queue"):

  | Case | What it holds |
  |---|---|
  | `lanes` | three lanes, six steps: a person, an agent, a check in focus, a tool, a made outcome; a logged line, a line both ways, labels with and without tools |
  | `plain` | no lanes, three steps in a row, no frame, no caption |
  | `framed` | `lanes` with a frame label and a caption |
  | `stacked` | `lanes`, drawn in 375px |
  | `detail` | a step with tools, two sub lines and a detail |
  | `lanes-dark` | `lanes`, dark |
  | `mini` | `lanes` as the small sketch |
  | `mini-dark` | `mini`, dark |

  Each passes `checkRules` with no problems: a unit test in `@tasos/cases` checks it.
- `frame.css`: a diagram case is drawn 1024px wide, the room a board needs, and `stacked` at 375px.

- [ ] **Step 1: Write the cases and the tests, then run them**

- In `markup.spec.ts`, for both frameworks:
  - "the diagram is a figure headed by its title, its board hidden, its steps an ordered list";
  - "a box reads its kind, tools, name and detail, and hides its sub lines when it has a detail";
  - "a plain board draws no lanes, frame or caption";
  - "with less room than the board, the steps stack": in `stacked`, the steps' boxes share one left edge, and the
    page's scroll width is its width;
  - "the small sketch is hidden from assistive tech, and draws a box and a name per step";
  - "the Astro diagram ships no script".
- In `@tasos/cases`' unit tests: "every diagram case keeps the diagram's rules".
- Add `diagram` to `resets.spec.ts`'s phone list.

Run: `npx playwright test test/twins -g "diagram"`
Expected: FAIL, as the parts don't exist.

- [ ] **Step 2: Write both organisms in both frameworks, their frames and their stories**

The Astro twin builds the same markup from the same engine calls: a byte-for-byte match is what the twin test checks.

- [ ] **Step 3: Run lint, the typecheck, the unit tests and the twins**

Expected: all pass. Every case is byte-equal between React and Astro in both engines, and holds under both resets.

- [ ] **Step 4: Commit**

---

### Task 4: Release v0.8.0

**Files:**
- Modify: every package's version, `package-lock.json`, `README.md`, `docs/release-notes/v0.8.0.md` (create)

- [ ] **Step 1: The README and the notes**

- **The README:**
  - `@tasos/diagram` gets its own paragraph and install line;
  - the React and Astro install lines gain its tarball;
  - the organisms list gains `Diagram` and `DiagramMini`;
  - the tokens paragraph names motion.
- **The notes:**
  - what the diagram is, and that a drawing is one prop of data;
  - the engine's package and `checkRules`;
  - the motion tokens and reduced motion;
  - what stays the caller's (the table above, in general words).

- [ ] **Step 2: Run the release check, then the full suite**

Run: `node scripts/release-rules.mjs v0.8.0`, then the full suite.
Expected: all pass.

- [ ] **Step 3: Pull request, checks, merge, tag `v0.8.0`**

Expected: the release workflow attaches one tarball more than v0.7.1: `@tasos/diagram`'s.

---

### Task 5: The site wears the diagram (portfolio), and goes live

**Files (portfolio):**
- Modify: `package.json`, `package-lock.json` (every `@tasos` package to 0.8.0, and `@tasos/diagram` added)
- Modify: `src/components/drawings/Diagram.tsx` (becomes a thin pass-through), `diagram.module.css` (drops what the
  organism carries)
- Modify: `src/lib/diagram.ts` (re-exports `@tasos/diagram`, so `src/content/diagrams.ts` and the tests keep their
  imports), `tests/unit/diagram.test.ts` (keeps only "the site's diagrams")
- Modify: the site's tests that select `[data-part="box"]`, `"label"` or `"note"`, to the new names

**Interfaces:**
- Consumes: `Diagram`, `DiagramMini` from `@tasos/react` 0.8.0; the engine from `@tasos/diagram` 0.8.0.

- [ ] **Step 1: Install v0.8.0 and switch**

- `Diagram` and `DiagramMini` pass the spec and the site's `.drawing` class through.
- The site keeps only the rules that set the drawing in its page.
- Whatever the organism now carries, the site drops.

- [ ] **Step 2: Check the build**

Run: `npm run build`.
Expected: it passes, and the weighted-rule count matches the React sheets the site imports.

- [ ] **Step 3: Run every check**

Run: the unit tests, types, lint, the browser tests, then `npm run test:visual` against the live site's baselines.
Expected: all pass, and every screenshot is identical:
- the case studies' drawings;
- the style guide's sample;
- the home card's sketch;
- at every width, light and dark, in both engines.

A shot that changes is a rule the site dropped wrongly: fix the site, never the baseline.

- [ ] **Step 4: Commit, pull request, checks, merge; deploy from main, tagged; checked live in both engines, light
  and dark**

---

## After the plan

- **Plan 8:** the window, the Terminal and the printout, on the shared-behaviour pattern.
- **Plan 9:** the portrait.
- **Milestone 5:** Vue, Svelte and Angular from Mitosis, their Storybooks, and the composed front door.
- **Milestone 6:** the website (the atomic map, and the component pages with the live framework switch).
- **Milestone 7:** 1.0.
- **Then the site:** the page fade (TAS-72) reads `--motion-page` and `--motion-ease`.
