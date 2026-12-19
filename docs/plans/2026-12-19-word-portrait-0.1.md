# word-portrait 0.1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public library, built from its first commit, that draws a word portrait. It has one framework-free engine and three wrappers (React, a custom element, Astro), and its first release is a GitHub Release, v0.1.0, with the packed package attached.

**Architecture:**
- An npm-workspaces repo with two members: the package (`packages/word-portrait`) and an Astro example (`examples/astro`).
- The engine is the portfolio's, moved in. Its three ties to the site become options with defaults.
- The layout is a pure function, pinned against output recorded from the portfolio's code.
- Each wrapper is held to pixel equality with the engine called directly, in Chromium and WebKit.

**Tech stack:**
- TypeScript 5.9, built to `dist` with `tsc`.
- Vitest 5, Playwright 1.66, ESLint 10 with typescript-eslint and react-hooks.
- Vite 8 to serve the browser test pages.
- React 19 for tests (the peer dependency is ≥18) and Astro 7.
- Node 26 (`.nvmrc`).
- GitHub Actions, pinned to the portfolio's commit hashes.

**Spec:** `docs/design.md`

## Global constraints

- **Licence:** MIT, `Copyright (c) 2026 Anastasios Koutsofavas`.
- **No portrait data:** no portrait data from the portfolio. Tests and the example use the made-up fixture in `packages/word-portrait/test/fixtures/ring.ts`.
- **No runtime dependencies:** `react` (≥18) and `astro` (≥5) are optional peer dependencies.
- **Server-safe imports:** importing any subpath under Node (server rendering) must not throw. Nothing touches `window`, `document`, `HTMLElement` or `customElements` at module top level.
- **Public text:** commits, issues, pull requests and docs carry no contact details. They name no host or server, and no local paths.
- **Commit identity:** repo-local `user.name` and `user.email`, copied from the portfolio's clone. That's the owner's name and GitHub's private relay address.
- **Commit messages:** end with `Made-With: Claude Code`, `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and the session line.
- **Pull requests:** end with the Claude Code line and the session link.
- **Flow:** issue, then branch, pull request, checks and merge commit (`gh pr merge N --merge -A <relay address>`). Only the first commit goes straight to main. Never force-push.
- **Engine behaviour:** for valid input the engine draws exactly what the portfolio's draws today. New validation only rejects input the portfolio never gives it.
- **The custom properties:**
  - names: `--ink --ink-3 --blue --green --action --paper --reveal-statement --reveal-name --reveal-role --reveal-skill --reveal-client --portrait-weight`;
  - light-mode fallbacks: `#000000 #666666 #000000 #8a8a8a #1d7374 #ffffff #8700ff #e20378 #8b7205 #2529d8 #3d8331`, weight `400`.

## Review focus

1. **Server rendering:** `import "word-portrait/element"` or `"word-portrait/react"` under Node must not throw. Expect it to do nothing until a browser loads it (Task 6's smoke test).
2. **A word that contains `</script>`:** given to the Astro component, it must still reach the element intact. Expect the same letters as when the word is passed as a property (Task 5).
3. **Colours given as `rgb()`, `hsl()` or names:** the page's colours may come in any CSS form. Expect the same pixels as their hex values (Task 3).
4. **An element removed and added again:** expect exactly one engine and no doubled listeners, so the portrait doesn't flicker or draw twice (Task 4).
5. **Bad input:** an empty word list, a ragged grid, or a `light` outside 0–1 or not a number. Expect a clear error for the first two, and a clamped or default value for the third. No NaN drawing (Tasks 2 and 4).

---

### Task 1: the repository

**Files:** `LICENSE`, `README.md` (a two-line stub), `.gitignore` (`node_modules`, `dist`, `test-results`, `playwright-report`, `.astro`)

- [ ] **Step 1:** `gh repo create anastasioskoutsofavas-cyber/word-portrait --public --description "A portrait drawn in words: one engine, with React, Web Component and Astro wrappers"`. It starts empty.
- [ ] **Step 2:** Clone it locally and set the repo-local identity. Commit the three files as "Start word-portrait: licence and readme" and push to `main`.
- [ ] **Step 3:** Repo settings: merge commits only (`allow_squash_merge=false`, `allow_rebase_merge=false`), `delete_branch_on_merge=true`. Add a ruleset `main` on the default branch, copied from the portfolio's main-branch ruleset but without `required_status_checks` until Task 2's workflow exists.
- [ ] **Step 4:** Check: `gh api repos/…/rulesets` lists it as active on the default branch, with no bypass actors, and the repo settings read back as set. Never try a push to main to test it.

### Task 2: the layout, its golden output, and the checks

**Files:**
- Create: the root `package.json` (private, workspaces `packages/*` and `examples/*`), `.nvmrc`, `tsconfig.base.json`, `eslint.config.mjs`, `.github/workflows/checks.yml`.
- Create: `packages/word-portrait/package.json`, `tsconfig.json`, `src/types.ts`, `src/layout.ts`, `src/index.ts`.
- Test: `packages/word-portrait/test/layout.test.ts`, `test/fixtures/ring.ts`, `test/fixtures/golden.json`.

**Interfaces:**
- Produces, in `types.ts`:
  - `type WordKind = "statement" | "name" | "role" | "skill" | "client"`;
  - `type Words = readonly (readonly [string, WordKind])[]`;
  - `type Letter = { r: number; c: number; b: number; ch: string; set: number; kind: WordKind | null; w: number; colour: number; reveal: number }`.
- Produces, in `layout.ts`:
  - `parseGrid(grid: string): { rows: number; cols: number; cells: { r: number; c: number; b: number }[] }`;
  - `buildStream(words: Words): Stream`;
  - `colourSet(b: number, set: number): number`;
  - `layout(grid: string, words: Words): Letter[]`, where `colour` is `colourSet(b, set)` and `reveal` is the portfolio's `revealIx`.
- Produces, as constants: `SEP = " · "`, `CUT = 0.03`, `KINDS`, `REVEAL_SET = 7`, `DEEP = 0.6`.
- `ring.ts` exports `ringGrid` (24 rows by 40 columns: a ring whose strength falls off from its middle, written in base 36 with `.` for empty) and `ringWords` (`word-portrait`/name, `one engine`/statement, `renderer`/role, `React`/skill, `Web Components`/skill, `Astro`/skill, `MIT`/client): all five kinds, so the golden output pins every reveal set.

- [ ] **Step 1: record the golden output** from the portfolio's code as it is:
  - In a scratch file in a fresh portfolio clone, import `buildStream`, `parseGrid` and `colourSet` from `src/lib/ascii-portrait.ts`.
  - Copy the engine's letter-list loop (lines 133–168) word for word, minus `delay`.
  - Take `KINDS` from `Object.keys(REVEAL)`, which the module exports. `REVEAL_SET` (7) and `DEEP` (0.6) aren't exported, so they're copied by hand: check both against the module's source before recording.
  - Run it on `ringGrid` and `ringWords` with `npx vitest run`, and write the letters to `golden.json`.
  - Don't commit the scratch file.
- [ ] **Step 2: write the failing tests** in `layout.test.ts`:
  - `"lays out the same letters as the portfolio's engine"`: `expect(layout(ringGrid, ringWords)).toEqual(golden)`;
  - `"reads the ring as 24 rows of 40 cells"`;
  - `"keeps colour in the mid-tones"`: `colourSet(0.3, 2)` is 2, `colourSet(0.6, 2)` is 3, `colourSet(0.95, 2)` is 0, `colourSet(0.3, 0)` is 0;
  - `"refuses an empty word list"`: `layout(ringGrid, [])` throws `/at least one word/`;
  - `"refuses a ragged grid"`: `parseGrid("ab\nabc")` throws `/same length/`.
- [ ] **Step 3:** run `npm test -w word-portrait`. Expected: it fails, because `layout` isn't defined.
- [ ] **Step 4: implement `layout.ts`.** Bodies come from the portfolio's `src/lib/ascii-portrait.ts`, with only the two refusals added.
- [ ] **Step 5:** run `npm test -w word-portrait`. Expected: 5 passed.
- [ ] **Step 6: write `checks.yml`.**
  - It has one job, `checks`, on `ubuntu-latest`, with the actions pinned by the portfolio's hashes.
  - It runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
  - It runs on `pull_request` and on pushes to `main`.
- [ ] **Step 7: ship it.** Open an issue "Lay out the letters as the portfolio does", then a branch, commit (with `docs/design.md` and this plan), pull request and green checks. Merge it, then add `required_status_checks` (`checks`, strict) to the ruleset.

### Task 3: the engine

**Files:**
- Create: `src/colour.ts`, `src/engine.ts`.
- Create: `test/browser/vite.config.ts`, `test/browser/pages/engine.html` and `engine.ts`, the root `playwright.config.ts`, `test/browser/engine.spec.ts`.
- Modify: `src/index.ts`.

**Interfaces:**
- Produces: `type PortraitOptions = { grid: string; words: Words; light?: number; pointerTarget?: HTMLElement; onFirstDraw?: () => void; font?: string; weight?: string; watchTheme?: (redraw: () => void) => () => void }`.
- Produces: `type Portrait = { destroy(): void }` and `createWordPortrait(canvas: HTMLCanvasElement, options: PortraitOptions): Portrait`.
- Produces: `DEFAULT_FONT = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'`, `DEFAULT_COLOURS` (the Global constraints' fallbacks), and `watchPageTheme(redraw)`.
- `watchPageTheme` observes `<html>` for `data-theme` and `class`, and `(prefers-color-scheme: dark)` for changes. It returns an unsubscribe function.
- Consumes: `layout()` from Task 2.
- Every test page sets `window.pixels = () => canvas.toDataURL()` and `document.body.dataset.drawn` on first draw, and passes `font: "monospace"`.

- [ ] **Step 1: write the failing browser tests.** They run under `reducedMotion: "reduce"` in both engines, on a 400px-wide canvas.
  - `"draws once, then calls onFirstDraw exactly once"`.
  - `"draws again in the new colours when the page switches to dark"`: set `data-theme="dark"` on `<html>` with the page's dark values; `pixels()` changes.
  - `"reads any CSS colour as the browser does"`: the page with `--ink: rgb(0 0 0)` and `--paper: white` gives the same `pixels()` as the page with hex.
  - `"falls back to the defaults where the page sets no colour"`: no custom properties gives the same pixels as the page with the defaults set.
  - `"stops listening when destroyed"`: after `destroy()`, pointer moves and theme changes draw nothing (`pixels()` stays the same).
  - `"refuses a bad colour after a good one"`: `resolveColour("#123456", "#ffffff")` is `#123456`, then `resolveColour("nope", "#ffffff")` is `#ffffff`.
  - `"takes a translucent colour as opaque, and a transparent one as unset"`: `resolveColour("rgb(255 0 0 / 0.5)", "#ffffff")` is `#ff0000`, and `resolveColour("transparent", "#ffffff")` is `#ffffff`.
  - Every test page passes `font: "monospace"`, so nothing waits on a download. `pixels()` is read only after `document.fonts.ready` and two animation frames.
- [ ] **Step 2:** run `npx playwright test engine`. Expected: it fails, because the page can't import `createWordPortrait`.
- [ ] **Step 3: implement `engine.ts`.** It's the portfolio's `createAsciiPortrait` body with three changes:
  - The letter list comes from `layout()`.
  - `FONT`, the weight and `onTheme` come from the options.
  - Colours go through `resolveColour(value: string, fallback: string): string` in `colour.ts`. It returns `#rrggbb`:
    - empty input, or input that `CSS.supports("color", value)` refuses, gives the fallback;
    - otherwise it paints one pixel on a 1×1 context and reads it back with `getImageData`, so any colour space comes back as sRGB;
    - a translucent colour counts as opaque (its alpha is dropped), and a fully transparent one gives the fallback.
  - `document.fonts.load` asks for the font option's first family.
- [ ] **Step 4:** run `npx playwright test engine`. Expected: 14 passed (7 tests × 2 engines). The two colour tests may run as unit tests in the browser page; either way they run in both engines. Add the browser tests to `checks.yml`, after installing `chromium webkit`.
- [ ] **Step 5:** commit, then issue, pull request, checks and merge: "The engine draws the portrait".

### Task 4: the custom element

**Files:**
- Create: `src/element.ts`, `test/browser/pages/element.html`, `test/browser/element.spec.ts`.

**Interfaces:**
- Produces: `class WordPortraitElement`, defined as `word-portrait` when the module loads in a browser.
- Attributes: `light` and `label`.
- Properties: `grid` and `words`.
- Data can also come from a child `<script type="application/json">{"grid":…,"words":…}</script>`.
- It has an open shadow root holding `<slot name="still">` and `<canvas part="canvas" role="img">`.
- It sets `data-drawn` on itself after the first draw. While `data-drawn` is set, `::slotted([slot=still])` is hidden.

- [ ] **Step 1: write the failing tests:**
  - `"draws the same pixels as the engine"`: compare `pixels()` from `element.html` and `engine.html` for the ring.
  - `"reads its words from a JSON script"`.
  - `"keeps one engine when moved"`: remove and re-append the element, then fire a pointer move. Exactly one redraw happens (count the `drawImage` calls through a wrapper on the canvas's context).
  - `"takes light between 0 and 1"`: `light="2"` draws as 1, and `light="abc"` draws as the default.
  - `"shows its still picture until it draws"`.
- [ ] **Step 2:** run the tests. Expected: they fail.
- [ ] **Step 3: implement `element.ts`.**
  - Guard the class and `customElements.define` behind `typeof HTMLElement !== "undefined"`.
  - Create the engine in `connectedCallback` and destroy it in `disconnectedCallback`.
  - A `light` change restarts the engine.
- [ ] **Step 4:** run the tests. Expected: 10 passed.
- [ ] **Step 5:** commit and ship: "A custom element draws it on any page".

### Task 5: the React component and the Astro component

**Files:**
- Create: `src/react.tsx` (starts `"use client";`), `src/WordPortrait.astro`.
- Create: `test/browser/pages/react.html` and `react.tsx`, and `test/browser/wrappers.spec.ts`.
- Create: `examples/astro/package.json`, `astro.config.mjs`, `src/pages/index.astro`.

**Interfaces:**
- Produces, in `react.tsx`:
  - `WordPortrait(props: { grid; words; label: string; light?; font?; weight?; className?; start?: "mount" | "idle"; pointerTarget?: (canvas: HTMLCanvasElement) => HTMLElement | null; onFirstDraw?: () => void })`.
  - It re-creates the engine when `grid`, `words`, `light`, `font`, `weight` or `start` change.
  - `onFirstDraw` and `pointerTarget` are read through refs.
  - `"idle"` waits for `requestIdleCallback` with a 1500 ms timeout, or 200 ms without it, as the portfolio does.
- Produces, in `WordPortrait.astro`:
  - props `{ grid; words; label: string; light?: number; still?: { src: string; srcset?: string; sizes?: string; width: number; height: number; alt?: string }; class?: string }`;
  - it renders `<word-portrait>` with the JSON script, with `<` written as `\u003c`, and the still image in `slot="still"`;
  - `<script>import "word-portrait/element";</script>`.
- The example's `index.astro` renders the ring at 400px.

- [ ] **Step 1: write the failing tests:**
  - `"the React component draws the same pixels as the engine"`;
  - `"the Astro example draws the same pixels as the engine"`, against `astro preview` on its own port as a second Playwright web server;
  - `"a word with </script> in it reaches the element whole"`: the example has a second portrait whose words include `"</script>"`, and the element's layout matches `layout()` for the same words;
  - `"the React component draws once under StrictMode"`.
- [ ] **Step 2:** run the tests. Expected: they fail.
- [ ] **Step 3: implement both wrappers.**
  - `package.json` `exports`:
    - `"."` → `dist/index.js` (types `dist/index.d.ts`);
    - `"./react"` → `dist/react.js`;
    - `"./element"` → `dist/element.js`;
    - `"./astro"` → `src/WordPortrait.astro`.
  - `sideEffects: ["./dist/element.js"]`.
  - `files: ["dist", "src/WordPortrait.astro"]`.
- [ ] **Step 4:** run the tests in both engines. Expected: they pass. Add `npm run build -w examples-astro` to `checks.yml`, before the browser tests.
- [ ] **Step 5:** commit and ship: "React and Astro wrappers, held to the engine's pixels".

### Task 6: the release

**Files:**
- Create: `.github/workflows/release.yml`, `scripts/smoke.mjs`.
- Write: `README.md` in full, covering what it is, install from a release address, the three wrappers' few lines, the custom properties, and the licence.

- [ ] **Step 1: write the failing smoke test** `scripts/smoke.mjs`:
  - Pack the package and install the tarball into a new temp project.
  - Under plain Node, import `word-portrait`, `word-portrait/react` and `word-portrait/element`.
  - Assert that `typeof createWordPortrait === "function"` and that nothing threw.
  - Assert that the tarball holds `dist/index.js`, `dist/react.js`, `dist/element.js`, `src/WordPortrait.astro`, `LICENSE` and `README.md`, and nothing from `test/`.
- [ ] **Step 2:** run `node scripts/smoke.mjs`. Expected: it fails if `element.js` touches `HTMLElement` at load, or a file is missing. Fix until it passes.
- [ ] **Step 3: write `release.yml`.**
  - It runs on tags `v*`, with `contents: write` permission.
  - It runs `npm ci`, the build, the unit tests and `node scripts/smoke.mjs`.
  - It packs the package: `npm pack --pack-destination .` inside `packages/word-portrait`.
  - Then `gh release create "$GITHUB_REF_NAME" packages/word-portrait/word-portrait-*.tgz --title "$GITHUB_REF_NAME" --notes-file docs/release-notes/$GITHUB_REF_NAME.md`.
  - Add the smoke test to `checks.yml`.
- [ ] **Step 4:** ship the README, the workflow and `docs/release-notes/v0.1.0.md` through a pull request.
- [ ] **Step 5:** tag the merge commit `v0.1.0` (annotated) and push the tag.
  - Check: the release exists with `word-portrait-0.1.0.tgz`.
  - Check: `npm i https://github.com/anastasioskoutsofavas-cyber/word-portrait/releases/download/v0.1.0/word-portrait-0.1.0.tgz` into a temp project works.

## Self-review

- **Spec coverage:** the engine is Tasks 2 and 3, the three wrappers are Tasks 4 and 5, and the shared tests run through Tasks 3–5. The example is Task 5, releases are Task 6, and the flow is Tasks 1–6. The portfolio switch and tokens are their own later plans, as the spec says.
- **Types:** `Words`, `WordKind`, `PortraitOptions` and `Portrait` are defined in Tasks 2 and 3, and used with the same names in Tasks 4 and 5.
- **Review focus:** every item has a test in its owning task: 1 in Task 6, 2 in Task 5, 3 in Task 3, 4 in Task 4, and 5 in Tasks 2 and 4.
