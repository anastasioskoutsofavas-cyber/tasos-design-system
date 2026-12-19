# Design system, plan 1: the three trials and the foundation — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learn what Mitosis, Astro in Storybook and Angular in Astro can do, then lay the system's foundation. The
foundation is the repository renamed and in packages, the tokens package, the website's skeleton on GitHub Pages,
the first release, and the live site wearing the released tokens with nothing changed to the eye.

**Architecture:**
- **This repository** is npm workspaces: `packages/tokens`, `packages/portrait` (today's `packages/word-portrait`)
  and `website`, an Astro site published to GitHub Pages.
- **The tokens:** the portfolio's token values and their generic CSS move into `@tasos/tokens`. The portfolio keeps
  only its site-specific CSS (the dark panel, the flipped window) and composes the rest from the package.
- **The visual check:** a screenshot harness in the portfolio proves each switch leaves every page identical.
- **Deferred:** the React, Astro, Mitosis and Storybook packages are created by the plans whose first components
  need them. Empty packages would be scaffolding with nothing to test.

**Tech Stack:**
- TypeScript 5.9 (NodeNext), npm workspaces, Vitest 5, Playwright 1.66 (Chromium, WebKit), ESLint 10, Node 26.
- Astro 7.5.2, GitHub Actions and GitHub Pages.
- The trials: Mitosis 0.14.4, Storybook 11.0.7 with `@storybook-astro/framework` 2.0.0, and `@analogjs/astro-angular`
  3.2.0 with Angular 22.3.4.

**Spec:** [docs/design-system.md](../design-system.md)

**Later plans:** plan 2 is atoms, plan 3 molecules, plan 4 organisms, plan 5 the compiled versions and Storybook,
plan 6 the website, and plan 7 version 1.0. Each is written after the one before it is done, so that plans 5 and 6
can use what milestone 0 finds.

## Global Constraints

- **Licence:** MIT, "Copyright (c) 2026 Anastasios Koutsofavas".
- **Public text:** commits, issues, pull requests and docs carry no contact details. They name no host and describe
  no server. They follow the portfolio's public-content rules.
  - In both repositories: no local paths, and no deploy, server or endpoint details in prose.
- **The flow:**
  - Every change is an issue, a branch, a pull request closing the issue, the "checks" status passing, then a merge
    commit.
  - main is protected with no bypass. Never push to main.
  - Commits end with the session's attribution lines.
- **The portfolio's content never enters this repository:** its case studies, CV, Terminal answers, contact flow,
  word lists or portrait. Examples and tests use made-up content.
- **Browsers:** every browser test runs in Chromium and WebKit.
- **GitHub Actions** are pinned to commit hashes, with the version in a comment.
- **Releases** are GitHub Releases with each package's `.tgz` attached. Nothing goes to the npm registry.
- **The live site must not change to the eye** after any switch. The visual harness in Task 9 is the proof.
- **The portfolio's tests:** what they check about the site stays the same. Imports and paths may be re-pointed, and
  tests that guard moved code move here with their assertions kept. Record the counts both sides: the portfolio's
  unit tests (437 today) plus the moved ones must be at least 437.
- **Every milestone goes live:** milestone 1 ends with the portfolio deployed on the released tokens.

## Review Focus

1. **A visitor whose dark mode is stored opens the system's website.** It must be dark from the first paint, with no
   light flash. *Test: Task 7, "dark from the first paint".*
2. **The website served under its GitHub Pages base path** (`/tasos-design-system/`). Fonts, CSS and links must
   resolve there with no 404, not just at `/` locally. *Test: Task 7, "every request stays under its base path".*
3. **The portfolio installed on a fresh machine** (CI, or a clean clone for a deploy). The tokens package must
   install from its release address with no local link. *Test: Task 10, the fresh-clone `npm ci` step.*
4. **A page printed while dark mode is on.** It must print in the light face, as today. *Test: Task 9, the `/cv/`
   print case.*
5. **Old links to `word-portrait`** (earlier pull requests, issues, clones) must still reach the repository after
   the rename. *Test: Task 5, the redirect check.*

---

## Milestone 0: three throwaway trials

Each trial runs in its own throwaway directory outside the repository and is deleted when its findings are written
down. The findings go into `docs/findings/milestone-0.md` (Task 4), the only thing the trials leave behind.

Each trial has a time-box of half a day. At the end of the box, stop and write down what is known.

### Task 1: Publish the design and this plan

**Files:**
- Already committed on the branch `design-system`: `docs/design-system.md` and this plan.

- [ ] **Step 1:** Open an issue: "The design system: design and first plan".
- [ ] **Step 2:** Rebase `design-system` on `origin/main`, push it, and open the pull request closing the issue. Its
  body summarises the design's goals and lists the plan's tasks.
- [ ] **Step 3:** Watch the checks. Expected: "checks" is SUCCESS.
- [ ] **Step 4:** Merge with a merge commit, authored as the repository's identity. Confirm the issue closed.

### Task 2: Trial — Mitosis compiles three parts

**Files (throwaway directory):**
- `mitosis.config.cjs`, `src/Glyph.lite.tsx`, `src/Card.lite.tsx`, `src/ThemeSwitch.lite.tsx`
- `reference/` (hand-written React versions)
- `harness/{react,vue,svelte,angular}/`
- `trial.spec.ts`

**The parts:**
- **`Glyph`:** prop `kind`, one of `"message" | "status" | "prompt" | "result" | "done" | "fail"`. It renders the
  glyph (● ✶ ❯ └ ✓ ✗) in a `span` with `aria-hidden="true"`.
- **`Card`:** prop `tone`, `"plain" | "quiet"`. It has a named slot `title`, the default slot, and a named slot
  `actions`. It is an outlined box: 1px `--color-ink`, radius `--diagram-radius`, padding `--space-3` and
  `--space-4`.
- **`ThemeSwitch`:** a `button` with `aria-label="Dark mode"` and `aria-pressed`.
  - On mount it reads `<html data-theme>`.
  - A click toggles `data-theme="dark"` on `<html>` and stores `"dark"` or `"light"` in `localStorage` under the key
    `theme`.

**What the harness renders:** each harness renders the same cases, on the portfolio's current token CSS saved as a
file:
- `#glyphs`: all six kinds;
- `#card`: title "Lighthouse", body "A made-up project, outlined.", action "Read more →";
- `#switch`.

- [ ] **Step 1:** Install `@builder.io/mitosis@0.14.4` and `@builder.io/mitosis-cli@0.14.4`. Write the three sources
  in the forms 0.14.4 documents for named slots, state and mount and unmount. Compile to `vue`, `svelte` and
  `angular`. Record any compile error verbatim.
- [ ] **Step 2:** Write the reference React versions by hand, and a Vite harness per framework (Angular through
  `@analogjs/vite-plugin-angular`).
- [ ] **Step 3: Write the trial's tests.** `shot(page, fw, id)` loads that framework's harness page and returns a
  screenshot of the element `#<id>`.

```ts
test("each framework draws the glyphs and the card exactly as React does", async ({ page }) => {
  for (const fw of ["vue", "svelte", "angular"]) {
    for (const id of ["glyphs", "card"]) {
      expect(await shot(page, fw, id)).toEqual(await shot(page, "react", id)); // PNG buffers, byte-equal
    }
  }
});
test("each framework's theme switch turns the page dark, says so and remembers", async ({ page }) => {
  // per framework: click → html[data-theme="dark"], aria-pressed="true", localStorage.theme === "dark";
  // click again → no data-theme, aria-pressed="false", localStorage.theme === "light"
});
```

- [ ] **Step 4:** Run them in Chromium and WebKit, and record each framework's result:
  - compiles yes or no;
  - pixels equal yes or no;
  - switch works yes or no;
  - fix-ups needed, as an exact list.

  **Rule:** a fix-up counts only if one script applied to every component makes it pass. Edits by hand to one
  component's output count as fail.
- [ ] **Step 5:** Note the results for Task 4. Keep the trial directory until Task 4 is written.

### Task 3: Trials — Astro in Storybook, and Angular in Astro

**Files (throwaway directories):**
- `storybook-astro/`: `Card.astro`, `Card.stories.ts`, `.storybook/main.ts`
- `astro-angular/`: `src/pages/index.astro`, `src/ThemeSwitch.component.ts`, `astro.config.mjs`

- [ ] **Step 1: Astro in Storybook.**
  - Set up `storybook@11.0.7` with `@storybook-astro/framework@2.0.0` and `astro@7.5.2`.
  - Add `Card.astro`: the same card as Task 2, with real named slots.
  - Write a story with a `tone` control and slot content, following the framework's documented way to fill slots.
  - Run `npx storybook build`.
- [ ] **Step 2: Test it.** A Playwright test opens the built `iframe.html?id=<the story>&viewMode=story` and
  expects the text "Lighthouse" visible. With `&args=tone:quiet` it expects the card's `data-tone` to be `"quiet"`.
  Run it in Chromium and WebKit, and record pass or fail with the error verbatim.
- [ ] **Step 3: Angular in Astro.**
  - Set up `astro@7.5.2`, `@analogjs/astro-angular@3.2.0` and `@angular/*@22.3.4`.
  - Add `ThemeSwitch` as a standalone Angular component, matching Task 2's.
  - In `index.astro`, render it twice: once with no client directive, and once as `client:visible` with
    `id="live"`.
  - Run `npx astro build`.
- [ ] **Step 4: Test it.**
  - The built `index.html`, read as text, contains both buttons' markup before any script runs.
  - In Chromium and WebKit, clicking `#live button` sets `html[data-theme="dark"]`.
  - Record pass or fail, and the page's total JavaScript in kB.

### Task 4: Write down what milestone 0 found

**Files:**
- Create: `docs/findings/milestone-0.md`

- [ ] **Step 1: Write the findings.** One section per trial: what was tried (versions), the result table from
  Tasks 2 and 3, the exact fix-ups, and the decision the design dictates:

| Result | Decision (from the design) |
| --- | --- |
| A framework fails Task 2 | That framework is dropped alone; the others stay |
| All three fail | The compiled frameworks are dropped and the owner is told; nothing else changes |
| Astro fails in Storybook | Astro is shown on the website; the Storybook front door links there |
| Angular fails in Astro | On component pages, Angular's tab shows its Storybook story |

- [ ] **Step 2:** Delete the trial directories. Open the issue and pull request "What the three trials found". Merge
  it once "checks" passes. Tell the owner the results in plain words.

---

## Milestone 1: the foundation

### Task 5: Rename the repository to `tasos-design-system`

**Files:**
- Modify: `package.json` (root `name` "tasos-design-system", `description`)
- Modify: `README.md` (title and first paragraph)
- Modify: `packages/word-portrait/package.json` (`repository.url`)

- [ ] **Step 1:** Rename: `gh api -X PATCH repos/anastasioskoutsofavas-cyber/word-portrait -f name=tasos-design-system`.
  Expected: the JSON's `full_name` is `anastasioskoutsofavas-cyber/tasos-design-system`.
- [ ] **Step 2:** Point the local clone at it: `git remote set-url origin
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system.git`.
- [ ] **Step 3: Check the redirect.** `curl -sI https://github.com/anastasioskoutsofavas-cyber/word-portrait` returns
  301 with a `location` ending `/tasos-design-system`.
- [ ] **Step 4: Check the protection survived.** `gh api repos/anastasioskoutsofavas-cyber/tasos-design-system/rulesets`
  lists the same ruleset id as before the rename, still active.
- [ ] **Step 5:** Open the issue and pull request "The repository is the design system now". It contains the files
  above, with the README describing the system in two sentences and linking `docs/design-system.md`. Merge once
  "checks" passes.

### Task 6: Restructure into workspaces, and the tokens package

**Files:**
- Move: `packages/word-portrait/` → `packages/portrait/`
  - `name` becomes `@tasos/portrait`, `version` 0.2.0, `repository.directory` updates, and a `LICENSE` copy is added.
- Create in `packages/tokens/`:
  - `package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`, `LICENSE`;
  - `src/tokens.ts`, `src/css.ts`, `src/index.ts`, `scripts/emit.mjs`;
  - `test/css.test.ts`, `test/tokens.test.ts`, `test/fixtures/generic.css`, `test/fixtures/kinds.css`.
- Modify: the root `package.json`:
  - `workspaces` becomes `["packages/*", "website"]`;
  - `typecheck` becomes `npm run typecheck --workspaces --if-present`;
  - `test` becomes `npm test --workspaces --if-present`;
  - `build` becomes `npm run build --workspaces --if-present`.
- Modify: `playwright.config.ts`, so its paths point at `packages/portrait`.

**Interfaces:**
- **Produces `@tasos/tokens` 0.2.0:**
  - `tokens`: the portfolio's `tokens` object moved verbatim, comments included, `as const`;
  - `type Tokens = typeof tokens`;
  - `tokensToCss(t: Tokens = tokens): string`: the portfolio's output up to, not including, the dark-surface,
    flip and project-type rules;
  - `kindRules(t: Tokens = tokens): string`: the `[data-type]` and `[data-kind]` rules;
  - `cssFile(t: Tokens = tokens): string`: `tokensToCss(t) + kindRules(t)`;
  - `jsonFile(t: Tokens = tokens): string`: `JSON.stringify(t, null, 2) + "\n"`.
- **Files it ships:**
  - `@tasos/tokens/tokens.css` and `@tasos/tokens/tokens.json`, written by `scripts/emit.mjs` into `dist/` after
    `tsc`;
  - exports: `"."` → `dist/index.js`, `"./tokens.css"`, `"./tokens.json"`.
- **Produces `@tasos/portrait` 0.2.0:** the same exports as `word-portrait` 0.1.0 (`"."` and `"./element"`).

- [ ] **Step 1: Move the portrait package** and update every path, so it runs as before. Run `npm install`, `npm
  run typecheck`, `npm test` and `npx playwright test`.

  Expected: 5 unit and 14 browser tests pass, as before the move.
- [ ] **Step 2: Record the goldens** from the portfolio at `origin/main`, in a throwaway clone.
  - Call `tokensToCss(tokens)` and split its output at the first `:root .on-dark{` and the first `[data-type=`.
  - Assert that the three pieces joined equal the whole.
  - Save the first piece as `test/fixtures/generic.css` and the last as `test/fixtures/kinds.css`.
  - Delete the throwaway clone.
- [ ] **Step 3: Write the failing tests** in `packages/tokens/test/css.test.ts`.

```ts
it("writes the generic CSS the portfolio wrote, byte for byte", () => {
  expect(tokensToCss(tokens)).toBe(readFixture("generic.css"));
});
it("writes the project-type rules the portfolio wrote, byte for byte", () => {
  expect(kindRules(tokens)).toBe(readFixture("kinds.css"));
});
it("writes no rule that belongs to the portfolio alone", () => {
  for (const s of [".on-dark{", ".flip{", "data-terminal"]) expect(cssFile(tokens)).not.toContain(s);
});
it("makes the CSS file from the generic CSS, then the project-type rules", () => {
  expect(cssFile(tokens)).toBe(tokensToCss(tokens) + kindRules(tokens));
});
it("writes the tokens to JSON exactly", () => {
  expect(JSON.parse(jsonFile(tokens))).toEqual(tokens);
});
```

  **Moving the token tests:** copy into `test/tokens.test.ts` every test from the portfolio's
  `tests/unit/tokens.test.ts` whose subject is the token values or the generic CSS, assertions unchanged. Those
  about `.on-dark`, `.flip` or the hero window's faces stay in the portfolio. List both sets in the pull request.
- [ ] **Step 4:** Run `npm test -w @tasos/tokens`. Expected: FAIL, with the module not found.
- [ ] **Step 5: Implement** `src/tokens.ts` (moved), `src/css.ts` (the portfolio's function, split into
  `tokensToCss` and `kindRules`) and `scripts/emit.mjs`.
- [ ] **Step 6:** Run `npm test -w @tasos/tokens`. Expected: all pass. Then `npm run build -w @tasos/tokens` and
  `ls packages/tokens/dist`. Expected: `index.js`, `index.d.ts`, `tokens.css` and `tokens.json`.
- [ ] **Step 7:** Run lint, typecheck, test, build and the browser tests. Open the issue and pull request
  "Workspaces, and the tokens package". Merge once "checks" passes.

### Task 7: The website's skeleton, published by GitHub Pages

**Files:**
- Create in `website/`:
  - `package.json` (`@tasos/website`, private), `astro.config.mjs` (`output: "static"`, `base: "/tasos-design-system/"`);
  - `src/pages/index.astro`, `src/layouts/Page.astro`;
  - `public/fonts/` (the portfolio's three JetBrains Mono woff2 files and `OFL.txt`);
  - `test/website.spec.ts`.
- Create: `.github/workflows/pages.yml`
- Modify: `playwright.config.ts`
  - The projects become `portrait-chromium`, `portrait-webkit`, `website-chromium` and `website-webkit`, each with its
    own `testDir`.
  - A second `webServer`: `npm run build && npx astro preview --root website --port 4401 --ignore-lock`, at the URL
    `http://localhost:4401/tasos-design-system/`. The root build makes the packages first, then the website.
  - `--ignore-lock` keeps the preview in the foreground. Astro 7 otherwise moves it to the background when an AI
    agent runs it, and Playwright then reads it as having stopped.
- Modify: the root `package.json` (`@axe-core/playwright` as a dev dependency).

**What the page is:**
- `Page.astro` links `@tasos/tokens/tokens.css`, sets the font faces from `public/fonts`, and runs the portfolio's
  theme-before-paint script inline in `<head>`: if `localStorage.theme === "dark"`, set `data-theme="dark"` on
  `<html>`.
- `index.astro`:
  - title "Tasos — ~/system";
  - one `h1` "~/system";
  - the line "A design system: tokens, atoms, molecules and organisms, in Astro and React, the simpler parts compiled to Vue, Svelte and Angular. Its map is on its way.";
  - a link "the portfolio built from it" to `https://tasos.outboxed.net/`.

- [ ] **Step 1: Write the failing tests** in `website/test/website.spec.ts`. `cssVar(page, name)` returns
  `getComputedStyle(document.documentElement).getPropertyValue(name).trim()`.

```ts
const HOME = "/tasos-design-system/";
test("wears the system's tokens and its font", async ({ page }) => {
  await page.goto(HOME);
  expect(await cssVar(page, "--color-action")).toBe("#1d7374");
  expect(await page.evaluate(() => document.fonts.check('400 14px "JetBrains Mono"'))).toBe(true);
});
test("dark from the first paint for a visitor who chose dark", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    document.addEventListener("DOMContentLoaded", () => ((window as any).atLoad = document.documentElement.dataset.theme));
  });
  await page.goto(HOME);
  expect(await page.evaluate(() => (window as any).atLoad)).toBe("dark");
  expect(await cssVar(page, "--color-paper")).toBe("#181818");
});
test("every request stays under its base path and succeeds", async ({ page }) => {
  const bad: string[] = [];
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400 || u.origin !== "http://localhost:4401" || !u.pathname.startsWith(HOME)) bad.push(r.url());
  });
  await page.goto(HOME);
  await page.evaluate(() => document.fonts.ready);
  expect(bad).toEqual([]);
});
test("has a title, one h1, a main landmark, and nothing axe can fault", async ({ page }) => {
  await page.goto(HOME);
  await expect(page).toHaveTitle("Tasos — ~/system");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
```

- [ ] **Step 2:** Run `npx playwright test --project=website-chromium`. Expected: FAIL, because the web server can't
  build a website that doesn't exist.
- [ ] **Step 3:** Implement the website as described.
- [ ] **Step 4:** Run `npx playwright test`. Expected: all pass in all four projects.
- [ ] **Step 5: Write `pages.yml`.**
  - It runs on push to `main` and has `permissions: pages: write, id-token: write, contents: read`.
  - Steps: checkout, setup-node, `npm ci`, `npm run build`, then `actions/upload-pages-artifact` with
    `path: website/dist`, then `actions/deploy-pages`.
  - Pin the actions to the commit hashes of their current releases.
- [ ] **Step 6: Turn Pages on** for workflow builds: `gh api -X POST
  repos/anastasioskoutsofavas-cyber/tasos-design-system/pages -f build_type=workflow`. Expected: 201, or 409 if it
  was already on.
- [ ] **Step 7:** Open the issue and pull request "The website's skeleton, on GitHub Pages". Merge once "checks"
  passes.
- [ ] **Step 8:** Watch the `pages` run on `main`. Then `curl -s -o /dev/null -w '%{http_code}'
  https://anastasioskoutsofavas-cyber.github.io/tasos-design-system/`. Expected: `200`. Open it in Chromium and
  WebKit: the font and the colours are right.

### Task 8: Releases, and version 0.2.0

**Files:**
- Create: `scripts/smoke.mjs`, `.github/workflows/release.yml`, `docs/release-notes/v0.2.0.md`
- Modify: `.github/workflows/checks.yml` (adds `node scripts/smoke.mjs` after Build)

**What the smoke script checks:**
1. It packs `packages/tokens` and `packages/portrait` into a temporary directory and installs both tarballs into a
   fresh temporary npm project.
2. In Node it imports `@tasos/tokens`, `@tasos/portrait` and `@tasos/portrait/element`. It expects `tokens.color.action
   === "#1d7374"`, and `WordPortraitElement === undefined` (no DOM).
3. It resolves `@tasos/tokens/tokens.css` and `@tasos/tokens/tokens.json`.
4. Each tarball lists only `package.json`, `LICENSE`, `README.md` if present, and `dist/**`.

It exits non-zero on any failure.

- [ ] **Step 1:** Write `scripts/smoke.mjs`, and make it fail first: run it before the tokens package's `files`
  field is set. Expected: FAIL on the tarball's contents.
- [ ] **Step 2:** Fix the `files` fields, then run `node scripts/smoke.mjs`. Expected: "smoke: ok".
- [ ] **Step 3: Write `release.yml`.**
  - It runs on push of tags `v*`, with `permissions: contents: write`.
  - Steps: checkout, setup-node, `npm ci`, `npm run build`, `node scripts/smoke.mjs`.
  - Then, for each of `tokens` and `portrait`: `npm pack --pack-destination ../../release`, run inside the package's
    folder.
  - Then `gh release create "$GITHUB_REF_NAME" release/*.tgz --title "$GITHUB_REF_NAME" --notes-file
    "docs/release-notes/$GITHUB_REF_NAME.md"`, with `GH_TOKEN: ${{ github.token }}`.
- [ ] **Step 4:** Write `docs/release-notes/v0.2.0.md`. It describes the two packages, how to install each from the
  release address, and that 0.1.0 was never released.
- [ ] **Step 5:** Open the issue and pull request "Releases", and merge it once "checks" passes.
- [ ] **Step 6: Tag the release.** `git tag -a v0.2.0 <the merge commit> -m "v0.2.0"`, then `git push origin
  v0.2.0`. Watch the `release` run.
- [ ] **Step 7: Check it.** `gh release view v0.2.0 --json assets --jq '.assets[].name'` lists
  `tasos-tokens-0.2.0.tgz` and `tasos-portrait-0.2.0.tgz`. In an empty temporary directory, `npm install
  https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.2.0/tasos-tokens-0.2.0.tgz`
  then `node -e 'import("@tasos/tokens").then(m => console.log(m.tokens.color.action))'` prints `#1d7374`.

### Task 9 (portfolio): the visual harness

**Files (portfolio repository):**
- Create: `playwright.visual.config.ts`, `tests/visual/pages.spec.ts`
- Modify: `package.json` (script `"test:visual": "playwright test -c playwright.visual.config.ts"`)

**The config:**
- `testDir: "tests/visual"`, and the same `webServer` as `playwright.config.ts`.
- Projects: `chromium` (Desktop Chrome) and `webkit` (Desktop Safari).
- `use: { reducedMotion: "reduce" }`.
- `snapshotPathTemplate: (process.env.VISUAL_DIR ?? "test-results/visual") + "/{projectName}/{arg}{ext}"`.
- `expect.toHaveScreenshot: { maxDiffPixels: 0, animations: "disabled", caret: "hide", scale: "css" }`.

**The spec:**
- The pages are every `index.html` under `out/`, read when the module loads, plus `/404.html`.
- For each page, at widths 375, 768 and 1440, in `light` and `dark`:
  - fix the clock at `2026-12-17T16:48:00Z`;
  - before load, seed `Math.random` (mulberry32, seed 1) and set `localStorage.theme`;
  - answer the window's weather request with the same fixed answer `tests/e2e/site.spec.ts` uses;
  - abort every request to another origin;
  - load the page, wait for `document.fonts.ready` and two animation frames;
  - then `toHaveScreenshot("<page>-<width>-<theme>.png", { fullPage: true })`.
- One more case: `/cv/` in dark, with the print media emulated, saved as `cv-print-dark.png`.

- [ ] **Step 1:** Write the config and the spec, then run `npm run build`.
- [ ] **Step 2: Take a baseline.** `VISUAL_DIR=<a directory outside the repository> npx playwright test -c
  playwright.visual.config.ts --update-snapshots`. Expected: every case writes a file.
- [ ] **Step 3: Check it holds still.** Run the same command without `--update-snapshots`, on the same build.
  Expected: every case passes with 0 pixels different. If any differs, find what moves and fix the harness, never
  the threshold.
- [ ] **Step 4: Check it catches a change.** Change `tokens.color.muted` from `#666666` to `#676767`, rebuild and
  run. Expected: FAIL on pages that draw muted text. Revert, then rebuild.
- [ ] **Step 5:** Open the issue and pull request in the portfolio, "A screenshot check for every page", recording
  the case count and Steps 3 and 4. Merge once its checks pass. It changes nothing a visitor sees, so it doesn't
  need a deploy.

### Task 10 (portfolio): the site wears the released tokens

**Files (portfolio repository):**
- Modify: `package.json` and `package-lock.json`
  - `npm install --save-exact https://github.com/anastasioskoutsofavas-cyber/tasos-design-system/releases/download/v0.2.0/tasos-tokens-0.2.0.tgz`
- Modify: `src/tokens/tokens.ts`
- Create: `tests/unit/fixtures/tokens.css.golden`, `tests/unit/tokens-golden.test.ts`
- Modify: `tests/unit/tokens.test.ts`, removing only the tests Task 6 moved.

**Interfaces:**
- Consumes: `@tasos/tokens`'s `tokens`, `Tokens`, `tokensToCss` and `kindRules` (Task 6).
- `src/tokens/tokens.ts` keeps its exports and their names:
  - `tokens` and `Tokens`, re-exported;
  - `windowIsDark`, unchanged;
  - `siteCss(t: Tokens): string`, new, holding the dark-surface and flip rules moved verbatim;
  - `tokensToCss(t: Tokens): string`, which returns `packageTokensToCss(t) + siteCss(t) + kindRules(t)`. Here
    `packageTokensToCss` is the package's `tokensToCss`, imported under that name.

- [ ] **Step 1: Write the failing test.** On `main`, before any change, save today's `tokensToCss(tokens)` output
  as `tests/unit/fixtures/tokens.css.golden`.

```ts
it("writes the same CSS as before the tokens moved, byte for byte", () => {
  expect(tokensToCss(tokens)).toBe(readFileSync("tests/unit/fixtures/tokens.css.golden", "utf8"));
});
```

  Then install the package and point `tokens.ts` at it with `siteCss` still empty. Run `npx vitest run
  tests/unit/tokens-golden.test.ts`. Expected: FAIL, the output missing the dark-surface and flip rules.
- [ ] **Step 2:** Move the dark-surface and flip code into `siteCss`. Run the same test. Expected: PASS.
- [ ] **Step 3: Run the portfolio's own checks.** Lint, `tsc`, every unit test, the build, and every e2e test
  (Chromium). Expected: all pass. The unit count is 437 minus the moved tests, plus the golden test, and the PR lists
  that sum.
- [ ] **Step 4: Run the visual check.** Take a baseline from `main` (Task 9, Step 2, in a fresh clone), then run
  `npm run test:visual` on this branch with the same `VISUAL_DIR`. Expected: every case passes, 0 pixels
  different.
- [ ] **Step 5: Install it as a stranger would.** In a fresh clone of the branch, run `npm ci && npm run build`.
  Expected: both succeed and the package comes from the release address.
- [ ] **Step 6:** Open the issue and pull request in the portfolio, "The site wears the design system's tokens".
  Merge once its checks pass.
- [ ] **Step 7: Deploy the merged commit** by the portfolio's own deploy procedure, dry run first. Tag the deploy.
  Then check the live pages answer and look the same.
- [ ] **Step 8:** Tell the owner: milestone 1 is live, with the website's address and the release's address.
