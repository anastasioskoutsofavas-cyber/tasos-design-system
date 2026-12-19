# word-portrait: design

## Intent

Tasos's portfolio draws its hero portrait in words: the letters of a name, roles, skills and clients, set on a grid
taken from a photo, each letter as strong as the photo is dark there. The drawing code never needed React; the site
wraps it in a 66-line component.

This repository makes that drawing code a library, built from its first commit. One framework-free engine, with a short
wrapper for each of three frameworks, React, Web Components and Astro, each in that framework's own idiom. It shows in
code what the portfolio's Voy case study claims: one source can ship components for several frameworks.

The owner approved this design on 19 December 2026. They wanted "a clean build from the beginning", so this is a new
repository, not packages cut out of the portfolio's.

## Goals

- **One engine:** `createWordPortrait(canvas, options)`, plain TypeScript with no dependencies. It is the portfolio's
  engine moved here. For the same grid and words it lays out exactly the same letters as before. A test pins that,
  against output recorded from the portfolio's code before the move.
- **Three wrappers:**
  - `word-portrait/react`: a `<WordPortrait>` component;
  - `word-portrait/element`: a `<word-portrait>` custom element for any page;
  - `word-portrait/astro`: an Astro component that renders the still picture and starts the element.
- **Held to the same tests:** each wrapper draws the same pixels as the engine called directly, with the same input
  and size, under reduced motion.
- **An Astro example app** in `examples/astro`, built and tested on every pull request.
- **Releases on GitHub:** each version is a GitHub Release with the packed package attached. Nothing goes to the npm
  registry. The portfolio installs a release by its address.
- **The same flow as the portfolio:** issues, branches, pull requests, checks that must pass, merge commits, and a
  protected main branch.

## Non-goals

- **No portrait in the package.** The owner's grid and words stay in the portfolio, so the MIT licence covers the
  code, not their portrait. Tests and the example use made-up grids and words.
- **No compiler that turns one component into every framework.** That would be a new toolchain for one component,
  and its output reads as generated code.
- **No Vue or Svelte wrappers for now.** Three wrappers are enough to make the point. The engine leaves room for
  more.
- **No npm publishing.** The owner chose to keep it on GitHub.

## Anti-goals: failures even if it works

- The portfolio's portrait changes in any way after it switches to the library.
- A wrapper's portrait differs from the engine's.
- The package ships anyone's portrait data.

## Constraints

- **Licence:** MIT, "Copyright (c) 2026 Anastasios Koutsofavas".
- **Public text:** commits, issues, pull requests and docs carry no contact details. They name no host and describe no
  server. They copy the portfolio's public-content rules.
- **Dependencies:** none at runtime. React (18 and later) and Astro are optional peer dependencies, needed only for
  their own wrapper.
- **Browsers:** tested in Chromium and WebKit.

## Approaches considered

| Approach | Trade-off | Verdict |
| --- | --- | --- |
| One core, short wrappers | The engine is already built this way; each wrapper reads as its framework's own code | Chosen |
| One component compiled to every framework | A toolchain for one component; generated-looking output | Dropped |
| The whole portfolio rebuilt in Astro too | Days of work, nothing new for a visitor, and it hides the React and Next.js work | Dropped on 16 Dec 2026 |

## The engine's interface

- **Options:**
  - `grid` (a string of rows of base-36 strengths, with `.` for empty);
  - `words` (pairs of a word and its kind: `statement`, `name`, `role`, `skill` or `client`);
  - `light` (0 to 1, how strong the letters are at rest);
  - `pointerTarget`;
  - `onFirstDraw`;
  - `font` (defaults to JetBrains Mono's stack);
  - `weight` (defaults to 400 when the page sets none);
  - `watchTheme` (how it hears that light or dark mode changed; by default, changes to `<html>`'s `data-theme` or
    `class`, and the system's colour scheme).
- **Colours:** read from CSS custom properties on the canvas: `--ink`, `--ink-3`, `--blue`, `--green`, `--action`,
  `--paper`, `--reveal-statement`, `--reveal-name`, `--reveal-role`, `--reveal-skill`, `--reveal-client`, and
  `--portrait-weight`.
  - Any CSS colour works, read as the browser resolves it.
  - Unset ones fall back to the portfolio's light-mode values.
- **Returns:** `{ destroy() }`.

## Left to the builder

The tooling's versions, file names inside `src`, and the test harness. These follow the portfolio's choices where it
has them: TypeScript, Vitest, Playwright and ESLint, with GitHub Actions pinned to commit hashes.

## Later, in their own plans

- **The portfolio switches to the library:** the React wrapper on the home page, unchanged. That plan's first task is a same-browser pixel comparison of the old engine against the library on the real grid, in light and dark mode, since 0.1's golden test pins the layout only. Its style guide shows all
  three wrappers side by side, with the few lines of code each takes.
- **A tokens package:** the portfolio's design tokens as CSS custom properties, typed and as JSON.
