# Design system, plan 3: the Terminal's molecules — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Terminal's five molecules (message and result, status, input box, status line, question picker)
by hand in React and in Astro, with the same pixels in both. Publish their stories and release them as v0.4.0. Then
switch the live site's Terminal to them, with nothing changed to the eye.

**Architecture:**
- **Where they go:** the existing workspaces.
  - `@tasos/react` and `@tasos/astro` gain the molecules.
  - `@tasos/behaviour` gains the spinner and the picker's keys.
  - `@tasos/tokens` gains the tones a part can be drawn in.
  - `@tasos/cases` gains their cases.
- **Slots are how content gets in.** What a caller writes into a molecule arrives differently in each framework:
  - in React, as children or a named prop;
  - in Astro, as the default slot or a named slot of the same name.

  The cases say it once: `text` holds the default slot and `slots` the named ones. Both twin pages draw both.
- **Interactive molecules follow the theme switch.**
  - The behaviour is framework-free.
  - React calls it from an effect.
  - Astro's script attaches it once per element, on load and again on `astro:page-load`.
- **The live site:**
  - The Terminal swaps its own versions for `@tasos/react`: the message and result, the thinking line, both input forms, the status line and the question picker.
  - Task 1 first extends the screenshot check to see the Terminal at work. The check must stay identical.

**Tech Stack:** as plan 2:
- React 19.3.1, Astro 7.5.2, TypeScript 5.9, Vite 8.4.4, Vitest 5, Playwright 1.66 (Chromium, WebKit).
- Storybook 11.0.7.
- The portfolio: Next 16.5.2.

**Spec:** [docs/design-system.md](../design-system.md), milestone 3: "Molecules, the same way." This plan takes the
Terminal's molecules. Plan 4 takes the page's molecules (see the table below).

## Global Constraints

- **Plan 2's Global Constraints hold**, with plan 2's final ruling: each Astro component keeps one
  `<style is:global>`, under `tds-` class names.
- **Every molecule:**
  - Its root carries `data-part="<molecule>"`.
  - Each named part inside it carries `data-part="<molecule>-<part>"`, so no test outside depends on its structure.
  - It takes `className` in React and `class` in Astro.
  - Each of its own rules is one `:where()`, followed at most by one pseudo-element (Task 2 widens the test to say so).
- **Content and data:**
  - **Content** is markup a caller writes, such as a message's words, a question or a hint. It goes in as children or a
    named `ReactNode` prop in React, and as the default slot or a slot of the same name in Astro.
  - **Data** is a list of items the molecule lays out, such as status items or options. It is props in both frameworks.
- **A molecule hard-wires no site copy, route, endpoint or storage.**
  - The only words it carries are about its own use: the picker's default hint.
  - A caller can replace them.
- **Cases use made-up content only.**
- **Live values:**
  - Where the site draws a part twice with different values, the molecule takes the live Terminal's values.
  - Today this is the status and the input box: the style guide's samples differ from the Terminal's.
  - The style guide keeps its own samples (Task 8), and the owner is asked about them.
- **The portfolio's tests:**
  - What they check stays the same.
  - A selector may move to `data-part`.
  - A test that guards code that moved, moves with it, its assertions kept.
  - The counts are recorded on both sides.
- **One build or browser run at a time.**

## Review Focus

1. **Enter while an input method is composing** (Japanese, Chinese, Korean).
   - Expected: the picker doesn't take it as Enter.
   - *Test: Task 6, "Enter while composing is not heard".*
2. **Reduced motion.**
   - Expected: the spinner holds on ✶, and the word doesn't sweep.
   - *Test: Task 3, "under reduced motion the status holds still".*
3. **Two pickers on one page.**
   - Expected: a letter picks only in the picker that has the focus, and their hints have different ids.
   - *Test: Task 6, "two pickers keep to themselves".*
4. **An Astro site with the client router.**
   - Expected: a picker or a spinning status swapped in by a page move works.
   - *Test: Task 3 and Task 6, on plan 2's router pages.*
5. **A message that wraps and holds a link.**
   - Expected: its second line hangs under the first word, in both frameworks.
   - *Test: Task 2, the case "wraps".*

---

## The molecules

The spec's first sort, as this plan and plan 4 confirm it against the portfolio's code.

| Molecule (spec) | Plan | React / Astro | The site switches | Stays the site's own (ruling) |
| --- | --- | --- | --- | --- |
| message and result | 3 | `Message`, `Result` | the Terminal's transcript, the printouts' dots, the style guide's samples | the greeting's ●, the error's └ and the printouts' link list: drawn at other indents |
| status | 3 | `Status` | the Terminal's thinking line | the style guide's sample, until the owner chooses |
| input box | 3 | `InputBox` | the command line, and the form that takes the questions' answers | the no-script form's lines (another look); the style guide's sample, until the owner chooses |
| status line | 3 | `StatusLine` | the Terminal's, the style guide's sample | the footer's: it is a sentence, not a list, and switching would change what a screen reader says |
| question picker | 3 | `QuestionPicker` | the Terminal's, the no-script form's, the style guide's | — |
| section link | — | — | — | all of it: it has no look of its own (the link atom with Next's link) and its scroll fix is for Next's router |
| title bar | 4 | | | |
| the window bar: lights and a centred title (not in the spec, drawn four times) | 4 | | | |
| work view switch | 4 | | | |
| work card and work row | 4 | one molecule with two looks | | |
| diagram parts (chip, tags, legend) | 4 | | | |

---

### Task 1: The screenshot check sees the Terminal at work (portfolio)

The page screenshots see the Terminal only at rest. Before any part moves, the check must see each molecule in use.

**Files:**
- Modify: `tests/visual/shots.ts`, `tests/visual/states.spec.ts`
- Create: the new states' baselines

**Interfaces:**
- Produces:
  - `State.before?: (page: Page) => Promise<void>`. It runs after the page settles and before the state's `how`.
  - `State.how` gains `"after"`: nothing is pointed at or tabbed to, and the shot is taken once `before` has run.
    `target` is still the part whose state is checked.
- Produces, the new states. All are on the home page, at the existing widths (375 and 1440), light and dark:
  - `answer-printed`: a command that prints a page (the messages' dots and their results). The shot is the printed
    turn.
  - `answer-thinking`: a question asked. The shot is the thinking line, while it shows.
  - `answer-link-hover`: a question whose answer holds a link. The link is pointed at, and the shot is the answer.
  - `question-picked`: the Terminal's first question, with its second option picked by its letter. The shot is the
    question.
  - `answer-typed`: the questions' answer field, with words typed in. The shot is the form and the key names under it.
  - `answer-error`: Enter pressed on an empty answer. The shot is the error.

- [ ] **Step 1: Write the six states and run them**

Run: `npm run build && npx playwright test --config playwright.visual.config.ts tests/visual/states.spec.ts`
Expected: FAIL. Each new state reports that its baseline doesn't exist, and the old ones pass.

- [ ] **Step 2: Write the baselines, then prove each new state holds still**

Run the update for the new states only. Then run them 5 times with `--repeat-each 5`.
Expected: all identical.

The thinking line shows for about two seconds. If it can't be shot reliably in that time, drop that state with a
ruling: the twin tests cover the status.

- [ ] **Step 3: Prove they see a change**

- Change the result's grey in `src/components/term/term.module.css` to the ink colour, and run.
  Expected: `answer-printed` and `answer-link-hover` fail.
- Revert, and run again.
  Expected: PASS.

- [ ] **Step 4: The whole check, and the browser tests**

Run: the full visual run, then `npx playwright test`.
Expected: every screenshot identical; the stray-baseline check passes; 561 browser tests pass.

- [ ] **Step 5: Commit, pull request, merge**

The issue says what the check didn't see. Main's baselines are the branch's, as in plan 2.

---

### Task 2: Slotted cases, the tones, and the message and result

**Files:**
- Modify: `packages/cases/src/case.ts`, `packages/cases/src/index.ts`
- Create: `packages/cases/src/message.ts`, `packages/cases/src/result.ts`
- Create: `packages/tokens/src/tone.ts`
- Modify: `packages/tokens/src/index.ts`
- Create: `packages/react/src/Message.tsx`, `Message.module.css`, `Result.tsx`, `Result.module.css`
- Modify: `packages/react/src/index.ts`
- Create: `packages/astro/src/Message.astro`, `packages/astro/src/Result.astro`
- Modify: the two twin pages: `packages/react/test/page/main.tsx` and the Astro case page
- Create: the Astro twin app's `Content.astro`, which draws a `Content`
- Modify: `test/twins/css.ts`, `test/twins/where.test.ts`, `test/twins/markup.spec.ts`
- Create: the two components' stories in `storybook/react/stories` and `storybook/astro/stories`

**Interfaces:**
- Produces, from `@tasos/tokens`:
  - `type Tone = keyof Tokens["ansi"] | "muted" | "action" | "ink"`.
  - `toneVar(tone: Tone): string`. It returns `var(--color-muted)`, `var(--color-action)` or `var(--color-ink)` for
    those three, and `var(--ansi-<name>)` for the rest.
- Produces, from `@tasos/cases`:
  - `type Run = string | { text: string; href: string } | { field: "line" | "lines" }`.
    - A `field` run is a text field holding the case's `value`: one line, or two lines that grow to four.
    - Each twin page draws it with its own framework's `TextField`.
  - `type Content = string | readonly Run[]`.
  - `Case.text?: Content` (it was a string) and `Case.slots?: Readonly<Record<string, Content>>`.
  - Prop values may also be plain records, and arrays of plain records: items, options, `other`.
  - The `Atom` type becomes `Part`.
- Produces, the components:
  - React `Message({ tone, as = "div", className, children }: { tone?: Tone; as?: "div" | "li"; className?: string; children: ReactNode })`.
  - React `Result({ className, children }: { className?: string; children: ReactNode })`.
  - Astro `<Message tone as class>` and `<Result class>`, each with a default slot.
- Produces, the markup:
  - `<Message>` is `<div data-part="message">`, or `<li>`. With a tone, it sets `--tone: toneVar(tone)` inline.
  - `<Result>` is `<p data-part="result">`.
- The rules: the portfolio's `.message` and `.result` rules (`src/components/term/term.module.css`, the first two
  groups), each in `:where()`.
- Cases, all made up:
  - **message:**
    - `plain`;
    - `toned` (green);
    - `wraps`: two lines in the frame, with a link run;
    - `dark`.
  - **result:**
    - `plain`;
    - `link`: a link run;
    - `dark`.

- [ ] **Step 1: Write the failing test for a pseudo-element after the `:where()`**

In `where.test.ts`, "calls a selector weightless only when all of it is one :where()" gains:

```ts
expect(weightless(":where(.a)::before")).toBe(true);
expect(weightless(":where(.a) ::before")).toBe(false);
expect(weightless(".a::before")).toBe(false);
expect(weightless(":where(.a)::before::after")).toBe(false);
```

Run: `npx vitest run test/twins/where.test.ts`
Expected: FAIL on the first line.

- [ ] **Step 2: Widen `weightless`, then run it**

A pseudo-element adds only what a caller's own `::before` rule adds too.

Expected: PASS.

- [ ] **Step 3: Write the cases and `toneVar`'s test**

`packages/tokens/test/tone.test.ts`, "a tone names its colour's custom property":

```ts
expect(toneVar("green")).toBe("var(--ansi-green)");
expect(toneVar("muted")).toBe("var(--color-muted)");
```

Run: `npx vitest run` in `packages/tokens`, then `npx playwright test test/twins/twins.spec.ts -g "message|result"`.
Expected:
- the unit test fails (no `toneVar`);
- every message and result case fails (no part to draw).

- [ ] **Step 4: Make the twin pages draw content and named slots**

Each page draws `text` and `slots` through its own `Content`:
- a string;
- a link, drawn with the framework's own `Link`;
- a text field.

React passes each named slot as the prop of the same name. Astro passes it as `<Fragment slot={name}>`.

If Astro can't take a slot name from a variable, the Astro page names each molecule's slots, with a ruling.

- [ ] **Step 5: Write `toneVar`, `Message` and `Result` in both frameworks**

- [ ] **Step 6: Markup tests**

In `markup.spec.ts`, for both frameworks:

"a message's dot and a result's hook are drawn, and screen readers skip them". Assertions:
- the `::before` `content` holds ● and ⎿;
- each part's accessible text is only its words.

- [ ] **Step 7: Stories, then the task's runs**

Run, one after another:
- `npm run lint`;
- `npm run typecheck`;
- `npm test`;
- `npx playwright test test/twins`.

Expected: all pass, and every message and result case is byte-equal in Chromium and WebKit.

- [ ] **Step 8: Commit, pull request, merge**

---

### Task 3: The status, with its spinner

**Files:**
- Create: `packages/behaviour/src/spinner.ts`, `packages/behaviour/test/spinner.test.ts`
- Create: `packages/react/src/Status.tsx`, `Status.module.css`
- Create: `packages/astro/src/Status.astro`
- Create: `packages/cases/src/status.ts`
- Create: the status's interaction test, `test/twins/status.spec.ts`, and its stories
- Modify: plan 2's router pages, which gain a spinning status
- Modify: `packages/cases/src/case.ts`, which gains `motion?: "reduce"`; `test/twins/helpers.ts`, whose `shoot` draws
  such a case under reduced motion

**Interfaces:**
- Produces, from `@tasos/behaviour`:

  ```ts
  startSpinner({ frames, interval, from, onFrame }: {
    frames: readonly string[];
    interval: number;
    from: string;
    onFrame: (frame: string) => void;
  }): () => void
  ```

  - Every `interval` ms it hands `onFrame` the next frame after the one shown, starting from `from` and going round.
  - Under reduced motion it calls nothing.
  - The function it returns stops it.
- Produces:
  - React `Status({ spin = false, tone, note, className, children }: { spin?: boolean; tone?: Tone; note?: ReactNode; className?: string; children: ReactNode })`.
  - Astro `<Status spin tone class>`, with a default slot (the word) and a `note` slot.
- Produces, the markup: `<p data-part="status">`, holding:
  - `<span data-part="status-glyph" aria-hidden="true">✶</span>`;
  - `<span data-part="status-word">`;
  - with a note, `<span data-part="status-note"> (…)</span>`.

  With `spin`:
  - the frames and their interval are the tokens' `claude.spinner`;
  - the root carries `data-spin`, and the word sweeps.
- Astro's script attaches to every `[data-part="status"][data-spin]`, once per element (`Symbol.for("tasos.status")`).
- The rules: the portfolio's thinking line, the live one (`src/components/hero/command-line.module.css`: the
  thinking line, its glyph, its word, the sweep and its reduced-motion rule), each in `:where()`.
  - The colour is `var(--tone, var(--color-action))`.
  - The note is in `--color-muted`.
  - The sweep's keyframes are `tds-status-sweep` in Astro.
- Cases:
  - `still`;
  - `noted`;
  - `toned` (cyan);
  - `spin`;
  - `dark`.

  The `spin` case is drawn under reduced motion in both pages (a case field, `motion: "reduce"`), so both hold still.

- [ ] **Step 1: Unit tests for `startSpinner`, with fake timers**

- "goes round the frames from the one shown": from `✶` in `["·", "+", "*", "✶", "*", "+"]` at 120 ms, three ticks
  give `*`, `+`, `·`.
- "under reduced motion it calls nothing".
- "stopping it stops the frames".

Run: `npx vitest run` in `packages/behaviour`.
Expected: FAIL (no module).

- [ ] **Step 2: Write `startSpinner`, then run it**

Expected: PASS.

- [ ] **Step 3: The browser tests, in both frameworks**

- "a spinning status turns its frames": the glyph's text changes within 500 ms.
- "under reduced motion the status holds still": the glyph stays ✶, and the word's `animationName` is `none`.
- Astro only: "a status swapped in by the router spins".

Run: `npx playwright test test/twins/status.spec.ts`
Expected: FAIL (no part).

- [ ] **Step 4: Write `Status` in both frameworks, with its cases and stories, then run the task's runs (as Task 2)**

Expected: all pass. The status cases are byte-equal.

- [ ] **Step 5: Commit, pull request, merge**

---

### Task 4: The input box

**Files:**
- Create: `packages/react/src/InputBox.tsx`, `InputBox.module.css`
- Create: `packages/astro/src/InputBox.astro`
- Create: `packages/cases/src/input-box.ts`
- Create: its stories
- Modify: `test/twins/markup.spec.ts`

**Interfaces:**
- Produces:
  - React `InputBox({ suggestion, className, children, ...form }: { suggestion?: ReactNode; className?: string; children: ReactNode } & Omit<ComponentProps<"form">, "children" | "className">)`.
  - Astro `<InputBox class …rest>`, with a default slot (the field) and a `suggestion` slot.
- Produces, the markup: `<form data-part="input-box">`, holding `<span data-part="input-box-place">`. The place
  holds:
  - the field;
  - when there is a suggestion, `<span data-part="input-box-suggestion" aria-hidden="true">`.
- The rules: the portfolio's live input (`src/components/hero/command-line.module.css`: the input, its ❯, the field's
  place, the suggestion, and the place's touch rules).
  - The window's values are swapped for the text field's own custom properties: `--field-line`, `--field-size` and
    `--field-scale`.
  - The caller sets those on the input box. The padding is `calc(var(--field-line, var(--type-body-line)) / 3)`.
- Cases:
  - `empty`: `text` is `[{ field: "lines" }]`;
  - `typed`;
  - `one-line`;
  - `suggestion`: an empty field, with a suggestion slot holding made-up words;
  - `dark`.

- [ ] **Step 1: Cases and a markup test**

"an input box draws ❯, which screen readers skip, and its suggestion is hidden from them".

Run: the twins for `input-box`, and the markup test.
Expected: FAIL.

- [ ] **Step 2: Write `InputBox` in both frameworks, with stories, then run the task's runs**

Expected: all pass. The cases are byte-equal, the one-line field included.

- [ ] **Step 3: Commit, pull request, merge**

---

### Task 5: The status line

**Files:**
- Create: `packages/react/src/StatusLine.tsx`, `StatusLine.module.css`
- Create: `packages/astro/src/StatusLine.astro`
- Create: `packages/cases/src/status-line.ts`
- Create: its stories
- Modify: `test/twins/markup.spec.ts`

**Interfaces:**
- Produces:
  - `type StatusItem = { text: string; tone?: Tone; href?: string; external?: boolean }`, from `@tasos/react`. The
    Astro component takes the same shape.
  - React `StatusLine({ items, label, className })`.
  - Astro `<StatusLine items label class>`.
- Produces, the markup: `<ul data-part="status-line" aria-label={label}>`, with one `<li>` per item.
  - An item with an `href` is the `Link` atom.
  - An `external` item opens in a new tab, with `rel="noopener noreferrer"`.
  - Each item is drawn in its tone.
- The rules: the portfolio's `.statusLine` group (`src/components/term/term.module.css`), with its " · " between
  items, each in `:where()`.
- Cases:
  - `plain`: four items, three toned;
  - `link`: one item links;
  - `dark`.

- [ ] **Step 1: Cases and markup tests**

- "a status line is a list its label names, and the dots between items are skipped".
- "an external item opens in a new tab, safely".

Expected: FAIL.

- [ ] **Step 2: Write it in both frameworks, with stories, then run the task's runs**

Expected: all pass.

- [ ] **Step 3: Commit, pull request, merge**

---

### Task 6: The question picker

**Files:**
- Create: `packages/behaviour/src/choice.ts`, `packages/behaviour/test/choice.test.ts`
- Create: `packages/react/src/QuestionPicker.tsx`, `QuestionPicker.module.css`
- Create: `packages/astro/src/QuestionPicker.astro`
- Create: `packages/cases/src/question-picker.ts`
- Create: `test/twins/question-picker.spec.ts`, and a picker page in each twin app that lists what it hears
- Modify: the router pages
- Create: its stories

**Interfaces:**
- Produces, from `@tasos/behaviour`. The first two are moved from the portfolio's `src/components/term/tone.ts`, and
  their tests from `tests/unit/term.test.ts`, assertions kept:
  - `letter(i: number): string`;
  - `optionForKey(key: string, count: number): number`;
  - `attachChoice(root: HTMLFieldSetElement, on?: { pick?: (value: string) => void; enter?: () => void }): () => void`.
- `attachChoice` behaves as follows:
  - **A letter or a number** picks an option, unless a modifier is held or the key is typed in the own-words field:
    - it clicks that option's radio, so every framework hears the radio's own change;
    - it moves the focus there, or into the own-words field when the option holds one;
    - it calls `pick`.
  - **Enter**, when `enter` is given and no input method is composing: prevented, then `enter()`.
  - **A click on an option** that comes from the pointer (`detail > 0`) and isn't in the own-words field: `pick`, once
    the browser has finished the click.
  - **The own-words field:** typing in it or going into it clicks its radio, if that radio isn't checked.
  - It attaches once per fieldset (`Symbol.for("tasos.choice")`), and the function it returns removes everything.
- Produces, React:

  ```ts
  QuestionPicker({ name, question, options, other, otherInput, defaultValue, value, onChange, onPick, onEnter,
    required, describedBy, hint = "Pick with ↑ ↓ or a letter, then Enter.", className })
  ```

  - The props are the portfolio's `Choice`'s, with `question` and `hint` as `ReactNode`. `hint={null}` draws none.
  - `onChange` hears the radios' own change events.
  - It keeps `onPick` and `onEnter` in a ref, and attaches once.
  - Nothing sets the own-words field's length; the caller does, through `otherInput`.
- Produces, Astro:
  - `<QuestionPicker name options other required describedBy value hint={false}? class>`, with a `question` slot and a
    `hint` slot. The default hint shows when the `hint` slot is empty; `hint={false}` draws none.
  - Its script attaches to every `[data-part="question-picker"]` on load and on `astro:page-load`.
  - It turns a pick into a bubbling `tds:pick` event (`detail: { value }`), and Enter into `tds:enter`.
  - The hint's id is unique on the page.
- Produces, the markup (the portfolio's, with parts named):
  - `<fieldset data-part="question-picker">`;
  - `<legend data-part="question-picker-question">`;
  - `<ul data-part="question-picker-options">`, with a `<label data-part="question-picker-option">` per option;
  - in each option, the radio, `<span data-part="question-picker-key" aria-hidden="true">A.</span>` and the label's
    `<span>`;
  - the own-words field in `<span data-part="question-picker-other">`;
  - `<p data-part="question-picker-hint">`.
- The rules: the portfolio's `.choice` group in `src/components/term/term.module.css`, each in `:where()`.
- Cases, all made up:
  - `plain`: three options;
  - `picked`: the second;
  - `other`: with an own-words option;
  - `other-typed`;
  - `no-hint`;
  - `focus`: the first radio tabbed to;
  - `dark`.

- [ ] **Step 1: Unit tests, moved**

`letter` and `optionForKey`: the portfolio's assertions, as they are. The behaviour package has no DOM library, as
the theme's tests stub theirs, so `attachChoice` is tested in real browsers (Step 3), not with a stub.

Run: `npx vitest run` in `packages/behaviour`.
Expected: FAIL (no module).

- [ ] **Step 2: Write `letter` and `optionForKey`, then run them**

Expected: PASS.

- [ ] **Step 3: Browser tests, in both frameworks**

On a page with two pickers, which writes what it hears into `[data-heard]`:
- "a letter picks, and the focus follows";
- "a number does the same";
- "the last option's letter goes into the own words";
- "a letter typed in the own words is a letter";
- "a modifier leaves the key to the browser";
- "a click picks once the click is done";
- "arrows choose without picking";
- "Enter is heard";
- "Enter while composing is not heard": a `keydown` with `isComposing: true` is dispatched;
- "going into the own words checks its option";
- "two pickers keep to themselves": B in the second checks only the second's B, and the two hint ids differ.

Astro only:
- "a picker swapped in by the router picks";
- "attaching twice keeps one": a second attach, then a letter, is heard once.

Run: `npx playwright test test/twins/question-picker.spec.ts`
Expected: FAIL (no part).

- [ ] **Step 4: Write `attachChoice` and `QuestionPicker` in both frameworks, with cases and stories, then run the task's runs**

Expected: all pass. Every picker case is byte-equal, the focus case included.

- [ ] **Step 5: Commit, pull request, merge**

---

### Task 7: Release v0.4.0

**Files:**
- Modify: every workspace's `package.json` (0.4.0) and the lock
- Modify: `README.md`, which gains a "Molecules" section: each molecule, its slots and data, in React and Astro, and
  install lines at v0.4.0
- Create: `docs/release-notes/v0.4.0.md`

- [ ] **Step 1: The release check names the tag before the versions change**

Run: `node scripts/release-rules.mjs v0.4.0`
Expected: FAIL. The packages carry 0.3.1.

- [ ] **Step 2: Versions, README, notes. Then run the full suite, the release rules for v0.4.0 and the smoke check**

Expected: all pass. The README test still passes.

- [ ] **Step 3: Pull request, merge, then release**

1. Tag `v0.4.0` on the merge commit, and push only the tag.
2. The release has five tarballs.
3. A stranger's install from the v0.4.0 addresses, into an empty folder, takes every `@tasos` package from them.
4. Pages rebuilds: the Storybooks show the molecules.

---

### Task 8: The site wears the Terminal's molecules (portfolio), and goes live

**Files:**
- Modify: `package.json` and the lock: `@tasos/tokens`, `@tasos/behaviour` and `@tasos/react` at v0.4.0
- Modify: `src/components/hero/CommandLine.tsx`, `command-line.module.css`, `PlainContact.tsx`, `Printed.tsx`
- Modify: `src/app/design-system/page.tsx`
- Modify: `src/components/term/Term.tsx` and `term.module.css`. They keep only the style guide's own status and input
  samples.
- Delete: `src/components/term/Choice.tsx`
- Modify: `src/components/term/tone.ts`. It keeps nothing the package has.
- Modify: the leftover copies of the lights' rules, in `src/components/Nav.module.css`,
  `src/components/drawings/diagram.module.css` and `src/app/design-system/page.module.css` (plan 2's deferred minor).
- Modify: tests whose selectors or imports change; `tests/unit/term.test.ts` loses what moved.

**Interfaces:**
- Consumes: Tasks 2 to 6's components and behaviour, from the v0.4.0 release.
- The window's values move to the input box's class: `--field-line`, `--field-size` and `--field-scale`.
- The thinking line becomes `<Status spin>` holding the site's word.

- [ ] **Step 1: Record the counts on main**

Count the unit and browser tests, and the screenshots.

- [ ] **Step 2: Install v0.4.0, switch each part, and remove the site's copies**

- [ ] **Step 3: Run lint, typecheck, unit tests, the build, the browser tests and the full screenshot check**

Expected:
- every screenshot identical, Task 1's included;
- the type-system scan passes over the package's new stylesheets;
- the browser tests pass, with only re-pointed selectors.

The counts differ only by the moved unit tests, recorded.

- [ ] **Step 4: Pull request, merge, and put the merged commit live**

1. Check every page live in Chromium and WebKit, light and dark.
2. Tag the deploy.
3. Ask the owner, on the report, whether the style guide should show the real status and input box.

---

## After the plan

- The whole plan is reviewed by a fresh reviewer. Its important findings are fixed test-first.
- The progress report marks plan 3 done.
- Then plan 4: the page's molecules.
