# Milestone 0: what the three trials found

19 December 2026. Three throwaway trials, each in its own directory outside this repository, deleted once this was
written. Every browser test ran in Chromium and WebKit. The design ([design-system.md](../design-system.md)) set the
rule for each outcome; the decision column applies it.

| Trial | Result | Decision |
| --- | --- | --- |
| Mitosis compiles a glyph, a card with slots and the theme switch | **Pass** in Vue, Svelte and Angular | All three compiled frameworks stay |
| An Astro component in Storybook 11 | **Partly**: it renders with its slots, but a published Storybook has no live controls for it | Astro gets its own Storybook, one story per variant; the front door links to the website for live Astro |
| An Angular component inside an Astro page | **Pass**: rendered on the server, and interactive when asked | Angular's tab on the website shows the real Angular component |

## 1. Mitosis

**Versions:**
- `@builder.io/mitosis` and `@builder.io/mitosis-cli` 0.14.4;
- Vue 3.5.48, Svelte 5.62.0, Angular 22.3.4;
- React 19.3.1 for the reference, written by hand;
- Vite 8.4.4 and Playwright 1.66.0.

**Compiler options:**
- Angular: `standalone`, `typescript`;
- Vue: `typescript`, `api: "composition"`;
- Svelte: `typescript`.

**What was compiled:**
- **Glyph:** one prop, `kind`, drawing ● ✶ ❯ └ ✓ ✗.
- **Card:** a `tone` prop, two named slots (`title`, `actions`) and the default slot, styled only with the tokens.
- **Theme switch:**
  - it reads `<html data-theme>` when it mounts;
  - a click turns `data-theme="dark"` on or off and stores `theme` in `localStorage`.

| | Vue | Svelte | Angular |
| --- | --- | --- | --- |
| Compiles | yes | yes | yes |
| Glyphs, card and switch drawn exactly as React draws them (identical screenshots) | yes | yes | yes |
| The switch works: dark on, dark off, remembered, and reads a page that is already dark | yes | yes | yes |
| Fix-up steps | none | none | none |
| Edits by hand | none | none | none |

**Test totals:** 34 passed. A deliberate change proved the screenshot test can fail: the Svelte card's title drawn at
weight 400 instead of 700 failed, and passed again once restored.

**What plan 5 has to carry:**
1. **Angular 22 needs TypeScript 6.0** (its compiler asks for `>=6.0 <6.1`). This repository uses 5.9, so the Angular
   package builds with 6.0. The newest `@angular/build` is 22.3.2.
2. **Mitosis writes Angular's older `*ngIf`**, deprecated since Angular 20 but still working in 22. Its newer
   `signals` mode would avoid it, but it fails to compile the card: it escapes the quotes around a string default.
   The classic mode stays until that is fixed upstream.
3. **Angular slots are selected by attribute name.** A slot called `title` makes users write `<span title>`, which
   clashes with HTML's own `title` attribute (a tooltip). Slots are named to avoid HTML's global attributes: for
   example `heading` and `actions`.
4. **Svelte comes out in Svelte 4's syntax** (`export let`, `on:click`, `<slot>`). Svelte 5 runs it in its legacy mode.
   It works; the label says so.
5. **Angular hosts get `:host { display: contents }`**, so layouts match the other frameworks with no extra work.

## 2. Astro in Storybook

**Versions:**
- `storybook` and `@storybook/builder-vite` 11.0.7;
- `@storybook-astro/framework` 2.0.0, a community framework;
- Astro 7.5.2.

**What works:**
- A built Storybook renders the Astro card. Its named slots are filled from the story's `args.slots`, its scoped
  styles apply, and the page reports no errors.
- A second story with different arguments renders its own version.
- While developing (`storybook dev`), the controls change the card live.

**What doesn't:**
- In a built Storybook, each Astro story is rendered once, when it is built. Changing a control there doesn't change
  the card.
- Live controls need the framework's server mode, an Astro adapter and a running server. GitHub Pages serves files
  only.

**Decision:**
- The Astro Storybook is published with one story per variant, and its stories say the controls are off.
- The front door links to the website, where each Astro component is shown live.

## 3. Angular inside Astro

**Versions:**
- `@analogjs/astro-angular` 3.2.0;
- Astro 7.5.2, Angular 22.3.4, TypeScript 6.0.

**What happened:**
- A standalone Angular component, written as Angular writes it today (signals, `@if`), rendered on the server: its
  markup is in the built page before any script runs.
- With `client:visible` it hydrated and worked.
- Without a client directive it stayed plain HTML.

**Cost:** the hydrated switch loads 110 to 150 kB of JavaScript before compression. On the website only the
component on show hydrates, and only when it scrolls into view.

**Decision:** the website's framework switch shows Angular's real component.
