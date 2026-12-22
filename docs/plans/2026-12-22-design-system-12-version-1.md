# Design system plan 12: version 1.0

**Goal:** release v1.0.0: a README that shows the system, the small faults fixed that hurt a person or would be a
breaking change to fix later, and the portfolio on it, unchanged to the eye.

**Design:** [the design](../design-system.md), milestone 7. **Ticket:** TAS-82.

## What 1.0 promises

From here a version number means something. A **major** version may change or remove a part's name, props, slots or
events, a `data-part`, a token, or a package's exports. A **minor** one adds. A **patch** repairs. A part's class names,
its inner markup beyond `data-part`, and the private packages (`cases`, `mitosis`) are not promised.

So this plan fixes first what the promise would lock in, and what leaves someone out. The other known leftovers can be
repaired in a patch, and stay on TAS-87 and TAS-89.

## Constraints

- React and Astro first; a fix to a part is made in every framework that has it.
- Pictures of every case stay as they are, in light and dark, except in forced colours.
- Each fix has a test that failed first.
- Nothing here names a person's contact details or where the portfolio is hosted.

## Tasks

1. **Forced colours.** With a high-contrast theme on, a stacked diagram keeps its lines and arrow tips, drawn in
   `CanvasText`; the word portrait draws in the theme's own colours on no box of its own, and its picture at rest shows
   until it does. Tests: `forcedColors: "active"`, light and dark, Chromium (the engine that has it), React and Astro
   for both parts and the compiled diagram.
2. **Screen readers.** A question's hint keeps an id that `aria-describedby` can follow when its `name` has a space
   (Vue, Svelte, Angular; React and Astro make theirs another way). The portrait's picture at rest is hidden from screen
   readers whatever its `alt`, since the canvas has the name (React, Astro).
3. **A part keeps what makes it that part.** In Vue and Angular, `attributes` can't replace a part's own `role`, `type`
   or `data-part`, as they can't in React, Astro and Svelte. Where React lets a page replace one, such as
   `aria-hidden`, so do they.
4. **The README shows the system:** a picture of the map in light and dark, the parts by level and framework, a first
   part on a page in three steps, what 1.0 promises, then the packages. A test holds its table to the parts there are.
5. **Release v1.0.0:** versions, install lines, notes; the release workflow; each package installed from its tarball in
   an empty project and one part drawn.
6. **The portfolio on 1.0.0:** its style guide gains a short section that links to the website and the Storybooks and
   keeps its own tables. Pictures of every page are compared with the live version's.

## Review focus

- A high-contrast theme that is light while the page is dark, and the other way about.
- A question whose `name` has quotes, a tab or several spaces, or two questions whose names differ only in those.
- `attributes` that change after the part is drawn, and ones set to `undefined`.
- A README reader with no knowledge of the project: can they get a part on a page from it alone?
- Installing 1.0.0 over 0.11.0, and a framework's package without its peers.
