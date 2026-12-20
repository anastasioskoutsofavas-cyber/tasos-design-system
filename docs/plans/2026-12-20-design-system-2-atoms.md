# Design system, plan 2: the atoms — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the seven atoms by hand in React and in Astro, with the same pixels in both. Publish their two
Storybooks and release them as v0.3.0. Then switch the live site to the React atoms, with nothing changed to the eye.

**Architecture:**
- **New workspaces:**
  - `packages/behaviour` (`@tasos/behaviour`, released): framework-free behaviour; for now, light and dark.
  - `packages/react` (`@tasos/react`, released): React 19 components styled with CSS Modules. `tsc` builds it, and
    the `.module.css` files are copied beside the JavaScript, so the consumer's bundler compiles them.
  - `packages/astro` (`@tasos/astro`, released): `.astro` components shipped as source in `dist`. Astro compiles
    them in the consumer.
  - `packages/cases` (private): every atom's example cases, written once, plus the frame the pixel tests draw them in.
  - `storybook/react` and `storybook/astro` (private): one Storybook each, built into the website under
    `storybook/react/` and `storybook/astro/`.
- **The twin test:** a React page (Vite, port 4402) and an Astro app (built and previewed, port 4403) draw every
  case. The case's element must give byte-identical screenshots in both, in Chromium and in WebKit.
- **No released package reaches npm for another.**
  - `@tasos/react` and `@tasos/astro` take `@tasos/tokens` and `@tasos/behaviour` as optional peers, asked for by `"*"`.
  - The consumer installs all of them from their release addresses, as the portfolio does.
  - The release check proves that a joint install takes the local tarballs.
- **The live site:** the portfolio swaps its inline lights, glyphs, cursor, link, moon and text fields for
  `@tasos/react`. Its screenshot check, extended to hover and focus states, must stay identical. There is one named
  exception (Task 9).

**Tech Stack:**
- React 19.3.1, Astro 7.5.2, TypeScript 5.9, Vite 8.4.4, Vitest 5, Playwright 1.66 (Chromium, WebKit).
- Storybook 11.0.7: `@storybook/react-vite` 11.0.7 and `@storybook-astro/framework` 2.0.0.
- `@vitejs/plugin-react` 6.3.1.
- The portfolio: Next 16.5.2.

**Spec:** [docs/design-system.md](../design-system.md). Milestone 2: "Atoms in React and Astro, with their cases,
stories and tests. The portfolio switches its atoms."

## Global Constraints

- **Licence and public text:** as plan 1.
  - MIT.
  - No contact details, no host, no server, deploy or endpoint details, no local paths.
  - Made-up content only: the portfolio's content never enters this repository.
- **The flow:** as plan 1.
  - Every change is an issue, a branch and a pull request that closes the issue.
  - The pull request merges with a merge commit once "checks" passes. Never push to main.
  - Commits end with the session's attribution lines.
- **Browsers:** every browser test runs in Chromium and WebKit.
- **Hand-built, in each framework's own idiom** (spec, "Decided"):
  - React: CSS Modules.
  - Astro: a `<style>` in each component.
  - No Astro component wraps a React component or a custom element.
  - Both use the tokens' CSS custom properties, never literal colours or sizes that a token holds.
- **Every atom:**
  - Its root element carries `data-part="<atom>"`, where `<atom>` is the atom's kebab-case name.
  - It takes `className` in React and `class` in Astro, merged with its own.
  - Each of its own CSS rules is wrapped in `:where()`, so the caller's class wins whatever order the stylesheets
    load in.
- **Interactive parts** (spec, "How interactive parts are built"):
  - The behaviour is framework-free TypeScript in `@tasos/behaviour`.
  - React calls it from a hook.
  - Astro renders the HTML on the server, and its `<script>` attaches the behaviour.
- **Cases are written once** in `@tasos/cases`. React and Astro draw every case, and their screenshots of it match
  byte for byte in both browsers.
- **Stories:** every story says that its version is hand-built.
- **The portfolio's tests** (spec): what they check about the site stays the same.
  - Imports may be re-pointed.
  - A selector may move to `data-part`.
  - The counts are recorded on both sides.
- **The live site must not change to the eye.** The only exception is the style guide's cursor sentence (Task 9).
- **One build or browser run at a time on the local machine.** It is short of memory.

## Review Focus

1. **A caller's class against the atom's own rule.**
   - The case: Next loads a package's CSS after the page's, so the atom's rule can come later in the cascade.
   - Expected: the caller's colour and size still win.
   - *Test: Task 2, "every atom rule is wrapped in :where()"; Task 9's screenshots.*
2. **Storage blocked** (private browsing, cookies off).
   - Expected: the moon still turns the page dark for this visit, and nothing throws.
   - *Test: Task 5, "the switch works with storage blocked".*
3. **A touch screen** (`pointer: coarse`).
   - Expected: a field is set at 16px, so the phone doesn't zoom, and is drawn at the page's size.
   - *Test: Task 6, "on a touch screen the field is set at 16px and drawn at its place's size".*
4. **Reduced motion.**
   - Expected: the cursor holds still.
   - *Test: Task 3, "the cursor holds still under reduced motion".*
5. **A stranger installs the released tarballs together.**
   - Expected: npm takes `@tasos/behaviour` and `@tasos/tokens` from those tarballs and never asks the registry for
     a `@tasos` name.
   - *Test: Task 8, the release check's "installed from the tarballs" assertion.*

---

## The atoms

The inventory (spec, "The first sort of the inventory"), as this plan confirms it against the portfolio's code. The
portfolio has only two of them as components today: the link and the moon. The rest are markup or CSS inside larger
parts.

| Atom | React / Astro | The portfolio switches | Left to a later milestone |
| --- | --- | --- | --- |
| `glyph` | `Glyph` | the style guide's glyph table, the printouts' glyphs, the skills drawing's ✓ | glyphs drawn by a message's, result's or input's `::before` (molecules); the spinner (the status molecule) |
| `lights` | `Lights` | the title bar's, the style guide's, the diagrams', the plugins panel's and the skills drawing's outlined lights | the Terminal's working lights, which are its buttons (the window organism) |
| `cursor` | `Cursor` | the command line's cursor, the skills drawing's cursor | — |
| `key` | `Key` | nothing: the site names no key in an element today | the key hints under the message questions (the input box molecule) |
| `link` | `Link` | `IntentLink`, which keeps prefetch-on-intent and passes Next's link in; the plain `<a>` in the command line, the printouts and the Terminal | — |
| `theme-switch` | `ThemeSwitch` | the title bar's moon, and the script that sets dark before the first paint | — |
| `text-field` | `TextField` | the command line's field and answers, the choice's own-words field, the no-script form's fields | the ghost suggestion and the field's growth (the input box molecule) |

---

### Task 1: The screenshot check sees states, and fails on a stray baseline (portfolio)

**Files:**
- Create: `tests/visual/shots.ts`, `tests/visual/states.spec.ts`, `tests/visual/baselines.spec.ts`
- Modify: `tests/visual/pages.spec.ts`

**Interfaces:**
- Produces:
  - `pageShots(): string[]` and `stateShots(): string[]`: every screenshot file name the check writes, without the
    project folder.
  - The state cases below, which Task 9 compares.

- [ ] **Step 1: Write `baselines.spec.ts`: "every baseline belongs to a screenshot".** It lists
  `<VISUAL_DIR>/<project>/*.png` and expects each name to be in `pageShots()` or `stateShots()`. A baseline with no
  screenshot fails, listing the stray names.
- [ ] **Step 2: RED.** Copy a baseline to a stray name in a copy of the baseline folder, then run the spec against
  that copy. Expected: FAIL naming the stray file.
- [ ] **Step 3: Move the page list into `shots.ts`, and write `states.spec.ts`.** Every state case is an element
  screenshot, at 1440px and 375px, in light and dark. Each focus state first presses Tab once and then focuses the
  element, so the browser draws the keyboard ring.

  | Case | Page | Element shot |
  | --- | --- | --- |
  | the menu's Work link: hover, keyboard focus | `/cv/` | `[data-navbar]` |
  | the moon: hover, keyboard focus | `/` | `[data-navbar]` |
  | the command line's field: keyboard focus, and focus by a click | `/` | `[data-window] form` |
  | the message flow's own-words field, focused by keyboard | `/` (type `message`, Enter, then go on to the first question with "Other") | the question's list |
  | a work card's link: keyboard focus | `/work/` | the first card |
  | a link in a paragraph: hover | the first case study | that paragraph |

  `pageShots()` keeps today's names exactly, so the existing baselines stay valid.
- [ ] **Step 4: GREEN.** Run `npm run test:visual` against a fresh baseline taken from this branch with
  `--update-snapshots=all`, twice. Expected:
  - every screenshot passes on the second run, with 0 retries;
  - the stray-file copy from Step 2 still fails;
  - the clean baseline passes.
- [ ] **Step 5: Commit, then issue, pull request and merge.** Once merged, take the baseline from main into a new
  folder outside the repository. Task 9 compares against it.

### Task 2: The packages, the twin test, and the glyph

**Files:**
- Create:
  - `packages/cases/{package.json,src/index.ts,src/glyph.ts,frame.css,fonts/*}`
  - `packages/react/{package.json,tsconfig.json,tsconfig.build.json,src/index.ts,src/css.d.ts,src/Glyph.tsx,src/Glyph.module.css,test/page/{index.html,main.tsx,vite.config.ts}}`
  - `packages/astro/{package.json,tsconfig.json,src/Glyph.astro,test/app/{astro.config.mjs,src/pages/cases/[atom]/[name].astro}}`
  - `scripts/copy-assets.mjs`
  - `test/twins/twins.spec.ts`
  - `test/twins/where.test.ts`
- Modify:
  - root `package.json`: workspaces in build order, and dev dependencies `react`, `react-dom`, `@types/react`,
    `@vitejs/plugin-react`. Its `test` script also runs `vitest run test/twins`, so the root's own unit tests run on
    every check;
  - `tsconfig.base.json`;
  - `eslint.config.mjs`;
  - `playwright.config.ts`;
  - `.github/workflows/checks.yml`.

**Interfaces:**
- Produces:
  - `type Case = { name: string; props: Record<string, string | number | boolean>; text?: string; state?: "hover" | "focus-visible"; theme?: "light" | "dark" }`.
  - `cases: Record<Atom, Case[]>`, where `Atom` is `"glyph" | "lights" | "cursor" | "key" | "link" | "theme-switch" | "text-field"`.
  - Both come from `@tasos/cases`, and later tasks add their atom's file.
- Produces: `Glyph({ kind, className }: { kind: GlyphKind; className?: string })`, where `GlyphKind` is
  `"message" | "status" | "prompt" | "result" | "done" | "fail"`.
  - It renders `<span data-part="glyph" data-kind={kind} aria-hidden="true">` holding the kind's character, from
    `tokens.claude.glyph`.
  - Its colour is inherited.
  - `Glyph.astro` has the same props.
- Produces, for every later atom:
  - the URLs `http://localhost:4402/?case=<atom>/<name>` (React) and `http://localhost:4403/cases/<atom>/<name>/`
    (Astro);
  - each draws `<div data-case="<atom>/<name>">` in the frame, with `data-theme` set from the case.

- [ ] **Step 1: Write the workspaces' order and the cases.**
  - Root workspaces, in this order: `packages/tokens`, `packages/behaviour`, `packages/cases`, `packages/portrait`,
    `packages/react`, `packages/astro`, `storybook/react`, `storybook/astro`, `website`. Packages build after what
    they import.
  - `glyph.ts` holds one case per kind, plus `message-dark`.
  - `frame.css` imports `@tasos/tokens/tokens.css` and the JetBrains Mono faces, copied from the website with their
    licence. It sets the body's paper, ink and type, and gives `[data-case]` `display: inline-block; padding: 8px`, so
    a focus ring falls inside the shot.
- [ ] **Step 2: Write `twins.spec.ts`.** For every atom in `cases` and every case:
  - open both URLs;
  - apply the state: hover the element, or press Tab once and focus it;
  - screenshot `[data-case]` with `animations: "disabled"` and `caret: "hide"`;
  - `expect(Buffer.compare(react, astro)).toBe(0)`, attaching both PNGs on failure.

  Add projects `twins-chromium` and `twins-webkit` (800×600, DPR 1, reduced motion), and web servers on 4402
  (`vite`) and 4403 (`astro build && astro preview --port 4403 --ignore-lock`).
- [ ] **Step 3: Write `where.test.ts`: "every atom rule is wrapped in :where()".** It parses each
  `packages/react/src/*.module.css`, and expects every selector list to begin with `:where(`. A selector may begin
  with `:global(:root[data-theme="dark"]) :where(` instead.
- [ ] **Step 4: RED.** Run `npx playwright test --project=twins-chromium` and `npx vitest run test/twins`.
  Expected: FAIL. Nothing draws the glyph yet, and no module exists.
- [ ] **Step 5: Implement `Glyph` and `Glyph.astro`, the test page and the test app, and the build.**
  - `@tasos/react`'s build is `tsc -p tsconfig.build.json && node ../../scripts/copy-assets.mjs src dist .css`.
  - `"sideEffects": ["**/*.css"]`, `"files": ["dist", "LICENSE"]`.
  - The peers are `react ^19` and, optional, `@tasos/tokens "*"` and `@tasos/behaviour "*"`.
  - `@tasos/astro`'s build copies `src/*.astro` to `dist`, and its exports are `"./*": "./dist/*"`.
  - New packages start at version 0.3.0.
- [ ] **Step 6: GREEN.** Run `npm run build`, then both twin projects and the unit test. Expected: PASS, 7 cases × 2
  browsers.
- [ ] **Step 7: Prove that Next builds it.**
  - Pack `@tasos/react`, and install it into a throwaway clone of the portfolio.
  - Draw `<Glyph kind="done" />` on its 404 page, and run `npm run build`.
  - Expected:
    - `out/404.html` holds `data-part="glyph"` and ✓;
    - a stylesheet in `out/_next/static` holds the glyph module's `:where(` rule.
  - Delete the clone.
  - **If Next can't build it,** the package ships plain stylesheets instead of modules, with class names prefixed
    `tds-`, one per atom, imported by the component. Ledger the ruling and carry on.
- [ ] **Step 8: Update checks.yml.**
  - The order becomes `npm ci`, lint, build, typecheck, test, release rules, release check, browsers. Packages read
    each other's built types, so build comes before typecheck.
  - Commit, then issue, pull request and merge.

### Task 3: Lights, cursor and key

**Files:**
- Create: `packages/cases/src/{lights,cursor,key}.ts`
- Create: `packages/react/src/{Lights,Cursor,Key}.{tsx,module.css}`
- Create: `packages/astro/src/{Lights,Cursor,Key}.astro`
- Create: `test/twins/cursor.spec.ts`
- Modify: `packages/tokens/src/tokens.ts`, `packages/tokens/test/fixtures/generic.css`

**Interfaces:**
- Produces: `Lights({ className })`, which renders `<span data-part="lights" aria-hidden="true"><i/><i/><i/></span>`.
  - That markup is the portfolio's today. Its tests find the lights by `span[aria-hidden='true'] > i`.
  - Each light: `var(--term-light)` square, `1px solid currentColor`, round.
  - The row: `inline-flex`, gap `var(--term-light-gap)`, colour `var(--color-muted)`.
- Produces: `Cursor({ blink = true, className })`, which renders `<span data-part="cursor" aria-hidden="true">`.
  - It draws a block `var(--cursor-width, var(--term-cursor-width))` wide and
    `var(--cursor-height, var(--term-cursor-height))` tall.
  - Background `var(--cursor-color, var(--color-muted))`, `vertical-align: var(--cursor-align, top)`.
  - With `blink`, it blinks every `var(--term-blink)`, using its own keyframes.
- Produces: `Key({ children })`, which renders `<kbd data-part="key">`.
  - `font: inherit; color: inherit`. A terminal names its keys in plain text; the element gives them their meaning.
- Changes the tokens: `terminal.cursor` becomes `{ width: "1ch", height: "1lh", blink: "1.06s" }`. That is the block
  the site draws, where the tokens had a 2px bar the site never drew. The comment says "a block".

- [ ] **Step 1: Write the cases.**
  - lights: `light`, `dark`.
  - cursor: `blinking`, `still` (`blink: false`), `dark`.
  - key: `esc` (text "Esc"), `enter`, `arrow` ("↑").
- [ ] **Step 2: Write `cursor.spec.ts`: "the cursor holds still under reduced motion".**
  - On both URLs with `reducedMotion: "reduce"`: `animation-name` is `none`.
  - With `reducedMotion: "no-preference"` and `blinking`: it is not `none`.
  - With `still`: it is `none`.
- [ ] **Step 3: RED.** Run the twin projects and `cursor.spec.ts`. Expected: FAIL for the new atoms. Run the tokens'
  tests after editing the token values. Expected: FAIL on `generic.css`.
- [ ] **Step 4: Implement the three atoms in both frameworks, and update `generic.css`.** The only difference in
  `generic.css` is the two cursor values.
- [ ] **Step 5: GREEN.** Run the full root suite: lint, build, typecheck, unit, browsers. Expected: PASS. Commit,
  then issue, pull request and merge.

### Task 4: The link

**Files:**
- Create: `packages/cases/src/link.ts`, `packages/react/src/Link.{tsx,module.css}`, `packages/astro/src/Link.astro`
- Create: `test/twins/link.spec.ts`
- Modify: `packages/react/test/page/main.tsx`, which adds the probe `?probe=link-component`.

**Interfaces:**
- Produces: `Link<C extends ElementType = "a">({ component, className, ...rest }: { component?: C; className?: string } & ComponentProps<C>)`.
  - It renders `component` (default `"a"`) with every other prop passed on, `data-part="link"` and the atom's class.
  - It holds no state and has no `"use client"`, so a server component can pass it Next's link.
- Its look:
  - `color: inherit`;
  - under the pointer or the keyboard: `color: var(--color-action); text-decoration-line: none`;
  - its keyboard ring: `outline: var(--focus-width) solid var(--focus-color); outline-offset: var(--focus-offset)`.
  - These are the portfolio's global link rules, now the atom's own.
- `Link.astro` renders an `<a>` with the same look, and its default slot is the text.

- [ ] **Step 1: Write the cases:** `plain`, `hover`, `focus` (`focus-visible`), `dark`, `dark-focus`. Each has the
  text "Read the notes" and `href: "#notes"`.
- [ ] **Step 2: Write `link.spec.ts` against the probe. "a link passes its props to the component it is given":**
  - the probe draws `<Link component={Fake} href="/x" aria-current="page" prefetch={false}>`, where `Fake` renders
    `<a data-fake>` with its props;
  - the anchor has `data-fake`, `href="/x"`, `aria-current="page"`, `data-part="link"` and the atom's class, and
    `Fake` received `prefetch={false}`.
- [ ] **Step 3: RED, then implement, then GREEN.** Run the twin projects and `link.spec.ts`. Expected: FAIL, then
  PASS. Commit, then issue, pull request and merge.

### Task 5: Light and dark: the behaviour and the moon

**Files:**
- Create: `packages/behaviour/{package.json,tsconfig.json,tsconfig.build.json,src/index.ts,src/theme.ts,test/theme.test.ts}`
- Create: `packages/cases/src/theme-switch.ts`
- Create: `packages/react/src/ThemeSwitch.{tsx,module.css}`, `packages/astro/src/ThemeSwitch.astro`
- Create: `test/twins/theme-switch.spec.ts`

**Interfaces:**
- Produces, from `@tasos/behaviour` (moved from the portfolio's `src/lib/theme.ts`, unchanged in behaviour):
  - `THEME_KEY = "theme"`;
  - `THEME_SCRIPT: string`, the same text as today's;
  - `isDark(): boolean`;
  - `onTheme(change: () => void): () => void`;
  - `setDark(dark: boolean): void`.
- Produces, new: `attachThemeSwitch(button: HTMLButtonElement): () => void`.
  - It sets `aria-checked` from `isDark()` and keeps it in step.
  - A click calls `setDark(!isDark())`.
  - It returns the detach function.
- Produces: `ThemeSwitch({ label = "Dark mode", className })`, with `"use client"`.
  - `<button type="button" role="switch" aria-checked aria-label={label} data-part="theme-switch">` holding today's
    moon SVG.
  - React reads the theme with `useSyncExternalStore(onTheme, isDark, () => false)`.
  - `ThemeSwitch.astro` renders the same button with `aria-checked="false"`. Its `<script>` calls
    `attachThemeSwitch` on every `[data-part="theme-switch"]`.
  - The look is today's, from the portfolio's `Nav.module.css` `.theme` rules, plus the keyboard ring.

- [ ] **Step 1: Write the cases:** `light`, `dark`, `hover`, `focus`, `dark-focus`.
- [ ] **Step 2: Write `theme.test.ts` (Vitest, with a stub `document` and `localStorage`):**
  - "THEME_SCRIPT is today's text";
  - "the script turns the page dark when dark is stored";
  - "setDark keeps the choice";
  - "setDark still turns the page when storage throws".
- [ ] **Step 3: Write `theme-switch.spec.ts`.** In both frameworks, on the twin pages:
  - "a click turns the page dark, checks the switch and keeps the choice";
  - "Space and Enter turn it";
  - "a stored dark page loads checked";
  - "the switch works with storage blocked": `localStorage.setItem` throws, set by an init script.
  - "it is at least 24 by 24".
- [ ] **Step 4: RED, then implement, then GREEN.** Expected: FAIL, then PASS in both browsers. Commit, then issue,
  pull request and merge.

### Task 6: The text field

**Files:**
- Create: `packages/cases/src/text-field.ts`, `packages/react/src/TextField.{tsx,module.css}`
- Create: `packages/astro/src/TextField.astro`, `test/twins/text-field.spec.ts`

**Interfaces:**
- Produces: `TextField(props)`.
  - Props: `{ multiline?: boolean; lines?: number | [number, number]; className?: string }`, plus the attributes of
    `<textarea>` when `multiline`, or of `<input>` otherwise, including `ref`.
  - It renders the bare `<textarea>` or `<input type="text">`, with no wrapper, since the portfolio's tests measure
    the field's parent. `data-part="text-field"`.
  - `lines: n` sets the height to n lines. `[a, b]` sets the minimum to a lines and the maximum to b. With no
    `lines`, the content decides the height.
- Its look is the base the portfolio's three fields share:
  - block, `box-sizing: border-box`, full width;
  - no margin, padding, border or radius;
  - transparent, `font: inherit`, `line-height: var(--field-line)`;
  - ink text and caret; a textarea doesn't resize and scrolls.
  - `--field-line` defaults to `var(--type-body-line)`, `--field-size` to `var(--type-body-size)` and
    `--field-scale` to `1`.
  - Under `pointer: coarse`:
    - `width: calc(100% / var(--field-scale))`;
    - the font size, the line height and the heights are each divided by `--field-scale`;
    - `transform: scale(var(--field-scale))`, with `transform-origin: 0 0`.
  - The keyboard ring is the site's.

- [ ] **Step 1: Write the cases:** `empty`, `typed` (value "Ada's notes"), `three-lines` (multiline,
  `lines: [2, 4]`), `focus` (`focus-visible`), `dark`.
- [ ] **Step 2: Write `text-field.spec.ts`.** In both frameworks:
  - "typing shows in the field";
  - "lines [2, 4] start at two lines and stop at four";
  - "on a touch screen the field is set at 16px and drawn at its place's size". With `hasTouch`, a `--field-size`
    of 16px and `--field-scale` 0.75, the computed font size is 16px, and the drawn height is the lines times the
    line height.
- [ ] **Step 3: RED, then implement, then GREEN.** Commit, then issue, pull request and merge.

### Task 7: The two Storybooks, on the website

**Files:**
- Create: `storybook/react/{package.json,.storybook/main.ts,.storybook/preview.ts,stories/*.stories.tsx}`
- Create: `storybook/astro/{package.json,.storybook/main.ts,.storybook/preview.ts,stories/*.stories.ts}`
- Create: `test/twins/stories.test.ts`
- Modify: `website/src/pages/index.astro`, `website/test/website.spec.ts`, `.gitignore`, `.github/workflows/pages.yml`

**Interfaces:**
- Consumes: `cases`, and every atom from Tasks 2 to 6.
- Produces:
  - `storybook/react` builds into `website/public/storybook/react/`, and `storybook/astro` into
    `website/public/storybook/astro/`. Both are ignored by git.
  - Story ids are `atoms-<atom>--<case>`.

- [ ] **Step 1: Write `stories.test.ts`: "every case has a story in both Storybooks".** For each atom file, the
  exported story names in `stories/<Atom>.stories.*` equal the cases' names in PascalCase.
- [ ] **Step 2: Add to `website.spec.ts`:** "the home links both Storybooks, and each draws the glyph". For both
  links, open `iframe.html?id=atoms-glyph--done` under the base path. Expected: ✓ is drawn and the page has no errors.
- [ ] **Step 3: RED.** Expected: FAIL. There are no stories and no links.
- [ ] **Step 4: Write the stories.**
  - Each story's `args` come from its case.
  - Every story's description says "Hand-built in React" or "Hand-built in Astro".
  - The Astro stories turn controls off (`parameters.controls.disable`), and their description says the controls
    are off in a published Storybook, with a link to the website.
  - Add the two links to the home.
  - `pages.yml` runs the root build, so the Storybooks are built before the website.
- [ ] **Step 5: GREEN.** Run the full root suite. Commit, then issue, pull request and merge. Once Pages has run,
  run `website.spec.ts` against the live address. Expected: PASS.

### Task 8: Release v0.3.0

**Files:**
- Create: `scripts/packages.mjs`, `docs/release-notes/v0.3.0.md`, `packages/tokens/test/content.test.ts`
- Modify:
  - `scripts/smoke.mjs`, `.github/workflows/release.yml`;
  - `packages/tokens/src/{css.ts,tokens.ts}`;
  - every public `package.json`'s version;
  - `README.md`.

**Interfaces:**
- Produces: `publicPackages(root: string): { name: string; dir: string }[]`, the workspace packages that aren't
  private, in workspace order. The release job and the release check both use it, in place of their fixed lists.

- [ ] **Step 1: Write the failing checks.**
  - **The release check:**
    - "every public package is packed";
    - "installed from the tarballs": every `@tasos` entry in the smoke app's `package-lock.json` resolves to a `file:`
      tarball;
    - "the React package keeps its client directive": the installed `dist/ThemeSwitch.js` starts with `"use client"`;
    - "every export target exists": for React and Astro, every `exports` target exists. Node imports only the
      packages with no CSS.
  - **`content.test.ts`:** "the shipped files name no site of the owner's". The built `dist` of `@tasos/tokens`,
    comments included, holds none of: `owner`, `portfolio`, `CV`, `case study`. That is deferred minor 16.
  - **A type test:** "tokensToCss takes any tokens of the right shape". A copy of the tokens with a colour changed to
    another string compiles and writes that colour. That is deferred minor 15.
- [ ] **Step 2: RED.** Expected: each check FAILS.
- [ ] **Step 3: Implement.**
  - `publicPackages`.
  - Widen `tokensToCss`'s input type, so each string literal becomes `string`.
  - Reword the comments.
  - Bump every public package to 0.3.0.
  - The README: what each package is, its install line by release address, and the website and Storybook addresses.
    That is deferred minor 20.
  - The release notes.
- [ ] **Step 4: GREEN.** Run the full root suite and `node scripts/smoke.mjs`. Expected: `smoke: ok`. Commit, then
  issue, pull request and merge.
- [ ] **Step 5: Tag v0.3.0, and push only the tag.**
  - Watch the release run.
  - Read its "Release rules" step's log: this is that step's first run on a real tag. Expected:
    `release rules: ok for v0.3.0`.
  - The release carries five tarballs: tokens, behaviour, portrait, react, astro.
  - In an empty folder, install all five from their release addresses. Expected: the lockfile's `@tasos` entries all
    resolve to the release addresses.

### Task 9: The site wears the atoms (portfolio), and goes live

**Files:**
- Modify:
  - `package.json`, `package-lock.json`;
  - `src/lib/theme.ts` (removed: its imports point at `@tasos/behaviour`), `src/app/layout.tsx`;
  - `src/components/{Nav.tsx,Nav.module.css,ThemeSwitch.tsx,IntentLink.tsx}`;
  - `src/components/hero/{CommandLine.tsx,command-line.module.css,Printed.tsx,Terminal.tsx,PlainContact.tsx,plain-contact.module.css}`;
  - `src/components/term/{Choice.tsx,term.module.css}`;
  - `src/components/drawings/{Diagram.tsx,PluginPanel.tsx,SkillsTerminal.tsx}`;
  - `src/app/design-system/page.tsx`, `src/content/design-system.ts`, `src/lib/printouts.ts`;
  - `tests/unit/fixtures/tokens.css.golden`, and the e2e imports of `THEME_SCRIPT`.

**Interfaces:**
- Consumes: v0.3.0's `@tasos/tokens`, `@tasos/behaviour` and `@tasos/react`, each installed by its release address.

- [ ] **Step 1: RED.** Install the three packages, then make two changes:
  - The golden test: re-point its fixture to today's output, with the two new cursor values. Running it against the
    old fixture first must FAIL, on exactly those two lines.
  - The style guide's cursor sentence: write it as "its cursor is a block ${width} wide that blinks every ${blink}".
- [ ] **Step 2: Switch, as the table in "The atoms" says.**
  - `IntentLink` renders `<Link component={NextLink} …>`, with its prefetch-on-intent unchanged.
  - The moon is `ThemeSwitch`, styled by its own module. `Nav.module.css` loses `.theme`.
  - `THEME_SCRIPT` comes from `@tasos/behaviour`.
  - The command line's field gets `--field-line: var(--win-line)`, `--field-size: var(--win-size)` and
    `--field-scale: var(--win-field-scale)` from its parent's class.
  - The fields keep their parents' wrappers.
  - The skills drawing's cursor sets `--cursor-width: 0.6em`, `--cursor-height: 1.15em`,
    `--cursor-align: text-bottom` and `--cursor-color: var(--color-ink)`, with `blink={false}`.
  - The unit tests that scan the site's CSS (`type-system.test.ts`) also scan
    `node_modules/@tasos/react/dist/*.module.css` (spec, "The portfolio's tests when code moves out").
- [ ] **Step 3: GREEN.** Run lint, `next typegen && tsc`, the unit tests (counts recorded), the build and the 561 e2e
  tests, then the screenshot check against Task 1's baseline from main. Expected:
  - every page and state screenshot is identical, with 0 retries, except `/design-system/` at every width, theme and
    browser;
  - the diff images show only the cursor sentence changed.
- [ ] **Step 4: Prove a fresh install.** On a fresh clone, `npm ci && npm run build`. Expected: the packages resolve
  from their release addresses, and the build passes.
- [ ] **Step 5: Commit, then issue, pull request and merge.** Deploy the merged commit as the portfolio's deploy rule
  says. Check every page live in Chromium and WebKit, light and dark. Tag `deploy-56`.

---

## After the plan

- **The final whole-branch review** reads this repository from plan 2's first commit and the portfolio's two pull
  requests.
- **The report** gets deploy 56's row, and milestone 2 marked done.
- **Plan 3, the molecules,** is written next.
