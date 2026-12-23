# The design system: design

## Intent

Tasos's portfolio is a macOS Terminal window: one font, black and white, cyan for actions, light first, and a moon
that turns it dark. It is built in Next.js from about 29 React components, most of them tied to the site's own
content.

This repository becomes that design, built the atomic way: tokens, then atoms, molecules and organisms. The same
system is made in several frameworks, so a recruiter, a client or an award jury can see one design kept identical in
each, and see that its author builds in all of them:

- **React, by hand.** The live site runs on these components. Next.js is the React version a visitor meets.
- **Astro, by hand.** Each part is an `.astro` component, put together with slots. The page arrives as finished
  HTML, and JavaScript runs only where a part is interactive.
- **Vue, Svelte and Angular, compiled.** The simpler parts are written once more in Mitosis's format and compiled
  to all three, and are always labelled as compiled.

People see it in two places:

- **The system's own website**, built in Astro from the Astro components. Its home page is a map of the whole
  system; each component has a page of its own.
- **One Storybook**, with every framework's components side by side, marked hand-built or compiled.

The owner set this direction on 19 December 2026. It replaces the narrower plan in [design.md](design.md): one
portrait with three wrappers. The portrait engine and its custom element, already merged, carry over as one
organism.

## Goals

1. **Tokens, from one source.** The colours (light and dark), the terminal colours, type, space, focus, glyphs,
   window, diagram and motion values move here from the portfolio. They ship as CSS custom properties, as typed
   TypeScript and as JSON. The portfolio stops keeping its own copy.
2. **An atomic inventory.** Every part of the site that carries no site content sorts into atoms, molecules or
   organisms (first sort below). Content stays in the portfolio, which hands it to the parts as props, slots or
   children.
3. **React components the live site runs on,** with no visible change to the site. Before and after each switch,
   every page is screenshotted at phone, tablet and wide sizes, in light and dark, in Chromium and WebKit, and the
   two sets must match.
4. **Astro components written by hand** in Astro's own idiom: props, named slots, scoped styles, and a `<script>`
   only for interactive parts. No Astro component wraps a React component or a custom element to get its look.
5. **The same pixels in every framework.** Each component has a set of example cases, written once. Every
   framework's version renders each case, and its screenshot must match the React version's, in Chromium and WebKit.
6. **Compiled versions** in Vue, Svelte and Angular, from Mitosis sources, for the atoms, the molecules and any
   organism that doesn't change once drawn. They are held to the same pixel tests.
7. **One Storybook front door.** There is one Storybook per framework (React, Astro, Vue, Svelte, Angular), joined
   by Storybook composition. Each story says whether its version is hand-built or compiled.
8. **The website**, in Astro, built from the system's own Astro components:
   - **Home: the atomic map.** One diagram in the site's drawing style: tokens into atoms, atoms into molecules,
     molecules into organisms, organisms into the live site. Choosing a part lights what it is made of and where it
     is used, then opens its page.
   - **A component's page: a Terminal session.** The system is shown as a folder tree down the side. The middle shows
     the component live, a switch between the five frameworks, and the selected framework's code. A status line runs
     along the foot. It looks like one more room of the portfolio.
   - **The switch changes the live component, not only the code** (the owner's choice). Picking Vue shows the Vue
     version itself, rendered on the page.
     - Astro hosts React, Vue and Svelte with its own integrations, and renders them on the server. A part that
       doesn't change still sends no JavaScript.
     - An interactive part loads its framework only when its version is shown.
     - Angular needs an outside integration, which milestone 0 tries. If it fails, Angular's tab shows that
       component's Storybook story instead.
     - A framework without a version of the component, such as the Terminal in Vue, says so in the switch. That
       framework isn't offered for the component.
   - Light first, the moon, phones, keyboard use, reduced motion. No JavaScript on a page except the interactive
     parts and the map.
9. **On the portfolio's domain.** The website and the Storybooks are served from tasos.outboxed.net/system/ since
   23 Dec 2026. GitHub Pages, where they were first, sends each old address on to the same page there.
10. **Releases.** Each version is a GitHub Release with each package packed and attached. Nothing goes to the npm
    registry. The portfolio installs releases by their address and pins the version.
11. **Every milestone goes live.** Each milestone ends with a release that the portfolio takes up and deploys, with
    the site unchanged to the eye.

## Non-goals

- **No plain React app.** The React components are shown on their own, in Storybook and on the website.
- **No redesign.** The site's look is settled. Making the system changes how the site is built, not how it looks.
- **No compiled interactive organisms.** The Terminal, the window and the portrait aren't compiled by Mitosis. In
  Vue, Svelte and Angular the portrait is available through its custom element; the others are React and Astro
  only.
- **No npm publishing.**
- **No Storybook MCP yet.** It may come later, with the owner's agreement.

## Anti-goals: failures even if it works

- **The live site changes to the eye** after it switches to the system.
- **A version passes for hand-built when it isn't.** This covers compiled output not labelled as compiled, and an
  Astro component that only wraps a React component or a custom element.
- **The portfolio's content enters this repository:** its case studies, CV, Terminal answers, contact flow, word
  lists or portrait. Examples and tests use made-up content.
- **Two frameworks' versions of a component differ** and no test fails.

## Constraints

- **Licence:** MIT, as now.
- **Public text:** commits, issues, pull requests and docs carry no contact details. They name no host and describe
  no server. They follow the portfolio's public-content rules.
- **The flow:**
  - Issues, a branch per change, pull requests, the "checks" status that must pass, and merge commits.
  - main is protected, with no bypass.
  - The portfolio changes the same way.
- **The portfolio, as it is:**
  - Next.js 16.5 static export, React 19.3, TypeScript 5.9, CSS Modules.
  - Vitest and Playwright with axe.
  - Its current 437 unit and 561 browser tests must still pass, unchanged, after every switch.
  - Its deploy isn't changed by this work.
- **Tools here, as now:**
  - TypeScript (NodeNext), npm workspaces, Vitest, Playwright, ESLint, Node 26.
  - Astro 7.5, Storybook 11.
  - GitHub Actions, pinned to commit hashes.
- **Browsers:** Chromium and WebKit.
- **Mitosis:** 0.14.4, released 27 November 2026; it has released about monthly this year. Whether it compiles
  this system's parts well is unknown until it has been tried (see milestone 0).
- **Astro in Storybook:** through the community framework `@storybook-astro/framework` 2.0, not a Storybook package.
  Milestone 0 tries it.

## Approaches considered

| Approach | Trade-off | Verdict |
| --- | --- | --- |
| This repository becomes the design system, with its own Astro website and Storybook on GitHub Pages; the portfolio installs its releases | A public project a recruiter can find on its own; the site's deploy stays as it is. A component change takes two pull requests, one for the release and one for the site to take it up, which releases can batch | **Chosen** by the owner, 19 Dec 2026 |
| The same, but the website and the Storybooks are served from the portfolio's own address | One domain for visitors. But five Storybooks would add thousands of files to every one of the site's deploys | Dropped |
| One repository for the site and the system together | A component and the page using it change in one pull request. But it restructures the live site's code, checks and deploy, which is the riskiest option. The checks get slower, and the system isn't a project anyone can find on its own | Dropped |

### Earlier calls this reverses

- "No compiler that turns one component into every framework" in [design.md](design.md). The owner now wants
  Mitosis for Vue, Svelte and Angular. It stays limited to the simpler parts and is labelled as compiled.
- "No Vue or Svelte wrappers for now", for the same reason.
- The plan's Astro wrapper rendered the portrait's custom element. The owner stopped it as not true Astro. The
  portrait's Astro organism draws its own canvas and starts the engine from a `<script>`.

## Decided

- **Live site:** the Next.js version, rebuilt on the React components.
- **Hand-built:** Astro and React. Each is styled in its own idiom: CSS Modules in React, a `<style>` in each Astro
  component. What every framework shares is the tokens, as CSS custom properties, and the pixel tests that keep the
  rules equal. (My call; it is what building properly in Astro means.)
- **Compiled by Mitosis:** Vue, Svelte and Angular, for the simpler parts.
- **Plain React:** shown only as the components themselves.
- **Storybook:** one per framework, joined into one front door.
- **The website:** the atomic map as home, Terminal-session pages for components. Each page's framework switch
  shows that framework's real component.
- **The repository's name:** `tasos-design-system`, beside `tasos-portfolio`.
- **Hosting:** the portfolio's domain (GitHub Pages until 23 Dec 2026); releases on GitHub; the portfolio pins versions.

## How interactive parts are built (my call)

These parts follow the portrait's pattern: the behaviour is framework-free TypeScript, and each framework puts its
own view over it. They are the theme switch, the question picker, the window (drag and full screen), the title bar's
reading progress and the Terminal.

- **React:** the view calls the behaviour from an effect.
- **Astro:** the component renders the HTML on the server. Its `<script>` attaches the behaviour to that HTML.

The Terminal's behaviour covers the parts every terminal has: the input, its history, the typed suggestions, the
transcript and the status line. What it answers stays in the portfolio, which passes in a function that takes a
question and returns the reply's parts.

## The portfolio's tests when code moves out (my call)

What a test checks about the site stays the same: what a visitor sees and can do. How a test finds the code may
change.

- **Imports and file paths:** a switch pull request may point them at the package.
- **Tests that guard code that moved:** they move into this repository with their assertions kept. Two examples are
  the portrait's weight rules and the font faces matching the weights.
- **Selectors:** a selector that depends on a CSS Module's compiled class name becomes a stable `data-part`
  attribute.
- **Unit tests that scan the site's CSS:** they scan the packages' CSS too.

The site-specific parts of today's tokens output stay in the portfolio: the dark panel, the Terminal's own mode and
the flipped window.

## What Mitosis covers, and when it only partly works (my call)

- **Interactive atoms and molecules:** they are compiled with their behaviour where Mitosis can attach it on mount
  and remove it on unmount. Examples are the theme switch, the view switch and the question picker. A part it can't
  do stays React and Astro only.
- **A framework that fails:** a framework whose output fails the pixel or interaction tests is dropped on its own.
  The ones that pass stay.
- **Fix-up steps:** one fix-up step in the build that applies to every component is allowed, and the label says so.
  A component that needs edits by hand isn't compiled; it is dropped from that framework.
- **Mitosis stops working:** Mitosis is pinned. If a later Node or a later framework breaks it, the compiled
  versions stay at their last release and the owner is told. They never block the hand-built work.

## The first sort of the inventory

The plan confirms this sort. **Rule:** a part belongs here if it carries no site content and reaches no site
endpoint. Otherwise it stays in the portfolio and is built from the system's parts.

- **Tokens:** colour, terminal colours, type, space, focus, glyphs, window, diagram, motion.
- **Atoms:**
  - link, with a prop for the framework's own link component, so the React link works in Next.js and anywhere else;
  - glyph;
  - the window's three lights;
  - cursor;
  - keyboard key;
  - theme switch (the moon);
  - the input's text field.
- **Molecules:**
  - message and result;
  - status;
  - input box;
  - status line;
  - question picker;
  - title bar (title, path, reading progress);
  - section link;
  - the work view switch (list or cards);
  - work card and work row;
  - diagram parts (chip, tags, legend).
- **Organisms:**
  - nav;
  - footer;
  - work list (as a list and as cards);
  - window;
  - Terminal;
  - diagram;
  - printout;
  - portrait.
- **Stays in the portfolio:**
  - the pages and their content;
  - the Terminal's answers and contact flow;
  - the greeting;
  - the weather in the title;
  - the case-study drawings, which are built from the system's diagram parts;
  - the rich-text helper;
  - the site's own metadata.

## Milestones

Each one ends with a release the portfolio takes up and deploys, unchanged to the eye, except milestone 0.

0. **Two throwaway tests, not merged:**
   - Mitosis compiles one atom, one molecule with slots and one interactive atom (the theme switch) to Vue, Svelte
     and Angular. They pass the pixel test against React, and the switch passes its interaction test.
   - An Astro component renders in Storybook 11 with its controls.
   - An Angular component renders inside an Astro page, on the server and interactive.

   **If Mitosis fails,** the compiled frameworks are dropped and the owner is told; nothing else changes.
   **If Astro fails in Storybook,** the Astro components are shown on the website, and the Storybook front door
   links there.
1. **Foundation:**
   - The repository is renamed first, before GitHub Pages is set up. A Pages site's address follows the
     repository's name and isn't redirected after a rename.
   - It is set up as packages: tokens, React, Astro, Mitosis, the portrait, the website,
     Storybook.
   - The tokens package is in place.
   - The website skeleton is published by GitHub Pages.
   - The portfolio switches to the tokens package.
2. **Atoms** in React and Astro, with their cases, stories and tests. The portfolio switches its atoms.
3. **Molecules**, the same way.
4. **Organisms**, the same way, with the interactive ones on the shared-behaviour pattern. The portrait's React
   organism is the wrapper built before the replan, which is held on a local branch.
5. **Compiled versions** for Vue, Svelte and Angular, with their Storybooks and the composed front door.
6. **The website:** the map and the component pages, in light and dark, on phones, with keyboard use and checked
   with axe.
7. **Version 1.0:**
   - The README shows the system.
   - The portfolio's style guide page gains a short section that links to the system's website and Storybook,
     and keeps its own tables.
   - The release notes.

## Left to the builder

- **Naming:** package names, file layout within each package, and how story and case files are named.
- **Code inside a component:** how the example cases are written, how the map learns what each part is made of, the
  Storybook host's framework, and the test harness.
- **Versions:** tool versions within the constraints above.
