# Compiled Vue, Svelte and Angular (milestone 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every finished part (25) in Vue, Svelte and Angular, compiled from one Mitosis source each, drawing the same pixels as React, with a Storybook per framework and one front door, released as v0.9.0.

**Architecture:** `packages/mitosis` (private) holds one `.lite.tsx` per part and the generator. The generator writes the sources of three public packages: `@tasos/vue` and `@tasos/svelte` ship `.vue` and `.svelte` files, as `@tasos/astro` ships `.astro`; `@tasos/angular` ships Angular's partially compiled JavaScript and its types. All three ship the same `styles.css`, taken from the Astro parts' global `tds-` styles, so no look is written a third time. The twin tests gain three pages and compare each with React's.

**Tech Stack:** Mitosis 0.14.4 (pinned), Vue 3.5, Svelte 5, Angular 22.3, TypeScript 6.0 for Angular only (5.9 elsewhere), Vite 8, Storybook 11, Playwright.

**Spec:** `docs/design-system.md` (goals 5 to 7; "What Mitosis covers"; milestone 5). Trial results: `docs/findings/milestone-0.md`, and the table below. Ticket: TAS-9.

## What a second trial found (22 December 2026)

Link, Message, StatusLine and a cut-down QuestionPicker were compiled, built and used in a browser in all three frameworks. All drew their content, and clicks and letter keys worked. None needed an edit by hand.

| Found | Rule |
| --- | --- |
| A prop named `class` is refused | The prop is `className` |
| Angular takes a part's tag from its name, and `<link>`, `<nav>`, `<footer>` are HTML's own; a nested `<link>` lost its words | Sources are named `TdsLink`, giving `<tds-link>`; the packages export them as `Link` |
| `as` is a reserved word in Angular's templates | The prop is `tag` |
| Svelte writes an unset style as `--tone: undefined` | Unset is `"inherit"`, which means the same as not setting it |
| `checked={false}` is written as an attribute by Angular, and so checks the radio | Boolean attributes are `cond ? true : undefined` |
| `{letter(i)}.` gains a space in Angular | Join words in one expression: `{letter(i) + "."}` |
| Mitosis can define a named slot, but can't fill another part's | No source fills a part's named slot: Nav writes the title bar's markup itself |
| Angular looks for an element before it exists | Fix-up 1: `@ViewChild(x)` becomes `@ViewChild(x, { static: true })` |
| Angular fails on a spread of nothing | Fix-up 2: `Object.keys(target)` becomes `Object.keys(target ?? {})` |
| Angular fills only the last of two `<ng-content>` | Fix-up 3: a slot drawn in two places goes through one `<ng-template>` |

The three fix-ups form the one step the spec allows: it runs on every Angular component, and the label says so.

## Global Constraints

- Mitosis is pinned at exactly `0.14.4`. A failure in the compiled packages never blocks React or Astro.
- No compiled file is edited by hand. A part that needs it is dropped from that framework, with a line in the README.
- Every compiled version is labelled "Compiled by Mitosis" in its story, the README and its file's first line; Angular's adds "with one fix-up step"; Svelte's says it is written in Svelte 4's syntax.
- Same pixels as React's, in Chromium and WebKit, for every case.
- The markup contract holds in every framework: the same `data-part`, roles and ARIA.
- Shipped files don't contain "owner", "portfolio", "CV" or "case stud…" (`scripts/smoke.mjs`).
- Public text names no host and gives no contact details. Every package has the same version.
- React's, Astro's and the site's look don't change.

## Review Focus

1. **A prop that changes after the first draw** (a status that stops spinning, a list that grows): the part follows it, and no timer or listener is left behind.
2. **An absent Boolean prop in Vue**, which Vue turns into `false`: `blink` and other props that are on by default stay on.
3. **Server rendering** (Nuxt, SvelteKit, Angular SSR): importing or drawing a part on a server touches no `window` or `document`.
4. **Two pickers on one page**: ids don't clash, and one's letter keys don't move the other.
5. **Words with quotes, `<` or `{{`**: they are shown as written, not run or lost.

## Files

- `packages/mitosis/`: `package.json` (private), `src/*.lite.tsx`, `generate.mjs`, `angular-fixups.mjs`, `styles.mjs`, `test/`
- `packages/{vue,svelte,angular}/`: `package.json`, `LICENSE`, `test/page/` (twin page). `src/` is generated and git-ignored; `dist/` is the build
- `test/twins/`: `helpers.ts` (addresses), `compiled.spec.ts`, `compiled-behaviour.spec.ts`; `stories.test.ts` extended
- `storybook/{vue,svelte,angular,front}/`
- `playwright.config.ts`, `scripts/smoke.mjs`, `package.json`, `README.md`, `website/src/pages/index.astro`, `website/test/website.spec.ts`

---

### Task 1: The pipeline, proved on Link and Message

**Files:** Create `packages/mitosis/**`, `packages/{vue,svelte,angular}/**`; modify root `package.json` (workspaces, in build order after `packages/astro`), `playwright.config.ts`, `test/twins/helpers.ts`; test `packages/mitosis/test/generate.test.ts`, `test/twins/compiled.spec.ts`.

**Interfaces:**
- Produces: `generate(outDirs: { vue: string; svelte: string; angular: string }): string[]` (the parts written, kebab-case); `fixAngular(code: string): string`; `styles(astroDir: string): string`; `compiled: readonly Part[]` exported from `packages/mitosis/parts.mjs`; `vuePage(id)`, `sveltePage(id)`, `angularPage(id)` in `helpers.ts`, on ports 4405, 4406 and 4407.
- Each package exports every part by its React name, and `./styles.css`.

- [ ] **Step 1: Write the failing unit tests**

```ts
it("gives a slot drawn twice one template", () => {
  const out = fixAngular('template: `<a><ng-content></ng-content></a><b><ng-content></ng-content></b>`');
  expect(out.match(/<ng-content/g)).toHaveLength(1);
  expect(out.match(/\*ngTemplateOutlet="contentSlot"/g)).toHaveLength(2);
});
it("finds an element when the part starts, and spreads nothing safely", () => {
  expect(fixAngular('@ViewChild("root") root')).toBe('@ViewChild("root", { static: true }) root');
  expect(fixAngular("Object.keys(target)")).toBe("Object.keys(target ?? {})");
});
it("leaves alone what needs no fix", () => {
  const one = "template: `<a><ng-content></ng-content></a>`";
  expect(fixAngular(one)).toBe(one);
});
it("takes every Astro part's styles, once each, in name order", () => {
  const css = styles("packages/astro/src");
  expect(css).toContain(":where(.tds-message)");
  expect(css).not.toMatch(/<style|<\/style/);
});
it("writes no name HTML already has", () => {
  for (const file of angularSources()) expect(file).toMatch(/selector: "tds-[a-z-]+"/);
});
```

- [ ] **Step 2: Run them:** `npx vitest run --root packages/mitosis`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement `fixAngular`, `styles`, `generate`,** and the two sources. Compiler options: Vue `{ typescript: true, api: "composition" }`, Svelte `{ typescript: true }`, Angular `{ typescript: true, standalone: true }`. `generate` throws, naming the part and framework, if Mitosis reports an error or prints "Could not prettify".
- [ ] **Step 4: Package builds.** Vue and Svelte copy their generated sources and an `index.js`/`index.d.ts` to `dist`. Angular builds with `ngc`, `compilationMode: "partial"`, `strictTemplates: true`, TypeScript 6.0 installed in that workspace only. Peers: the framework, plus `@tasos/{tokens,behaviour,diagram}` marked optional, as React's are.
- [ ] **Step 5: Run the unit tests.** Expected: PASS.
- [ ] **Step 6: Write the failing twin test.** `compiled.spec.ts` loops frameworks × `compiled` × cases, shoots React's page and the framework's with `shoot`, and expects `Buffer.compare` to be 0, attaching both pictures when it isn't. Each twin page reads `?case=`, as React's does, and draws text, links and fields inside a part with the package's own parts.
- [ ] **Step 7: Build the three twin pages, then run** `npx playwright test --project twins-chromium --project twins-webkit -g compiled`. Expected: PASS for link and message, in 3 frameworks and 2 engines.
- [ ] **Step 8: Prove the test can fail:** set a 400 weight on Svelte's link, see FAIL, restore it.
- [ ] **Step 9: Commit** "One source, three frameworks: the compiled packages, with Link and Message".

### Task 2: The rest of the parts that don't change once drawn

Glyph, Lights, Key, Cursor, Result, Chip, Tags, Flow, Legend, StatusLine, TitleBar, TextField, InputBox, Footer, WorkItem, WorkList.

**Interfaces:** Consumes Task 1's `compiled`; adding a part's name there is what puts it under test. Produces the parts' props, named as React's, except `tag` for `as` and `attributes` for what React spreads. `link` and `component` (a router's own link) aren't offered: the README says so.

- [ ] **Step 1: Add the 16 names to `compiled`; run the twin test.** Expected: FAIL for each new part.
- [ ] **Step 2: Write the sources,** each from its React part's markup with the `tds-` classes of its Astro part. TextField draws `<textarea>` or `<input>` in a `Show`. A named slot that may be empty (Footer's `command` and `comment`, InputBox's `suggestion`) also takes words as a prop, and draws nothing when it has neither.
- [ ] **Step 3: Pin Review Focus 2 and 5** in `compiled-behaviour.spec.ts`: a Cursor given no `blink` has `data-blink`; a Chip holding `"<b>" & {{x}}` shows exactly those characters. Both in all three frameworks.
- [ ] **Step 4: Run both specs in both engines.** Expected: PASS.
- [ ] **Step 5: Extend `markup.spec.ts`'s loop** from React and Astro to all five frameworks for the parts in `compiled`. Expected: PASS. Angular's host elements are skipped by its `>` selectors only where a host really sits between; change those selectors, not the parts.
- [ ] **Step 6: Commit** "The parts that don't change, compiled to Vue, Svelte and Angular".

### Task 3: The parts that act, the nav and the diagram

ThemeSwitch, ViewSwitch, Status, PathTitle, QuestionPicker, Nav, Diagram.

**Interfaces:** Consumes `isDark`, `onTheme`, `setDark`, `startSpinner`, `watchReading`, `attachChoice`, `letter` from `@tasos/behaviour`, and the engine from `@tasos/diagram`. Callbacks are props: `onChange`, `onPick`, `onEnter`, `onAction`.

- [ ] **Step 1: Write the failing behaviour tests,** in each framework:

```ts
test(`${f}: the switch turns the page dark and back, and is remembered`, …);   // data-theme, localStorage.theme, aria-checked
test(`${f}: a letter picks its option, and only in its own picker`, …);         // two pickers: "b" in the second leaves the first unchecked
test(`${f}: a status that stops spinning goes back to its star`, …);            // Review Focus 1: glyph "✶", no change over 500 ms
test(`${f}: a part taken away leaves nothing behind`, …);                       // no page error, no attribute change after unmounting mid-spin
test(`${f}: drawn on a server, a part touches no window`, …);                   // renderToString / render / renderApplication, in Vitest
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write the sources.** Behaviour attaches in `onMount` and detaches in `onUnMount`; `onUpdate` with `[props.spin]` or `[props.reading, props.path]` restarts it. The picker takes an `id` for its hint. Nav writes the title bar's markup itself, with a comment that the twin test holds it to TitleBar's.
- [ ] **Step 4: Add the seven names to `compiled`; run the twin, markup and behaviour specs.** Expected: PASS in both engines. A part that still fails in one framework after its source is right is dropped there, as the spec rules, with a ruling and a README line.
- [ ] **Step 5: Commit** "The parts that act, the nav and the diagram, compiled".

### Task 4: Three Storybooks and the front door

**Interfaces:** Each is built to `website/public/storybook/{vue,svelte,angular}`, and the front door to `website/public/storybook/index.html`. Stories are named as React's, so `stories.test.ts` checks all five the same way.

- [ ] **Step 1: Extend `stories.test.ts`** to the three new Storybooks. The description must match `^Compiled by Mitosis to (Vue|Svelte|Angular)`. Expected: FAIL.
- [ ] **Step 2: Build Vue's and Svelte's** with `@storybook/vue3-vite` and `@storybook/svelte-vite`, 11.0.x as the others.
- [ ] **Step 3: Build Angular's** with `@analogjs/storybook-angular` 3.2 (Vite, as the rest). If it can't build within its own workspace, use `@storybook/angular` and the Angular CLI, and ledger the change.
- [ ] **Step 4: The front door:** a small Storybook whose `refs` join the five, under React, Astro, Vue, Svelte and Angular, each marked "by hand" or "compiled". Test that it lists all five and opens a story from each, under the site's base path. If a published Storybook can't take same-site `refs`, the front door is a page of the website listing the five, and the ledger says so.
- [ ] **Step 5: Run** `npm run build && npx vitest run && npx playwright test --project website-chromium --project website-webkit`. Expected: PASS.
- [ ] **Step 6: Commit** "A Storybook for each framework, and one front door".

### Task 5: Release v0.9.0

- [ ] **Step 1: Extend `scripts/smoke.mjs`:** from the tarballs, a Vite app in each framework builds with a Link and a QuestionPicker. Expected: FAIL first, if anything a stranger needs is missing.
- [ ] **Step 2: Docs:** README and the website's page say the versions exist (no "will also be"), how to install each, what `tag` and `attributes` are, and that `link` isn't offered; release notes `docs/release-notes/v0.9.0.md`; every package at 0.9.0.
- [ ] **Step 3: Check the time CI takes.** The checks have 20 minutes and took 11 before this. If they pass 15, split the browser tests into two jobs that both feed `checks`.
- [ ] **Step 4: Full suite in both engines, the final review, one pass of fixes.** Then the pull request, checks, merge, and tag `v0.9.0`; nine tarballs attached.
- [ ] **Step 5: The site takes 0.9.0** (it uses none of the new packages): every page identical, then deploy. Close TAS-9.
