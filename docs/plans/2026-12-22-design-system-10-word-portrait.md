# Design system, plan 9: the word portrait, with its turn — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the portfolio's grown engine (the turn, the rest within five seconds, the light start) into `@tasos/portrait`, and draw it with a `WordPortrait` component in React and in Astro. Release v0.11.0, then switch the live site's hero to it with nothing changed to the eye.

**Architecture:**
- **One engine.** `@tasos/portrait` keeps what it has that the site lacks (any CSS colour, a chosen font, checks on its data) and takes what the site has grown since (the turn, `SETTLE`, columns off the screen left undrawn, the opening drawn first). The merge starts from the site's file, the one people see, and puts the package's extras on it. The site's own engine then goes.
- **One way to start it.** `mountPortrait` waits for an idle page, works the letters out in short steps, then draws. React, Astro and `<word-portrait>` all start through it.
- **The component is a figure:** a still picture the page gives, a canvas over it, and the styles that map the tokens to the engine's properties. Its place on the page is the caller's, and so is any motion of the whole. It keeps its room before it draws: a ratio worked out from the grid, passed as `--portrait-ratio` and read in a `:where()` rule, so a caller's own ratio wins.
- **The still is a frame of the canvas on a light page.** The component multiplies it into the page and, in dark mode, turns it negative and screens it, so it looks as the canvas will.

**Tech Stack:** as plan 8, with no new dependency. `@tasos/portrait` becomes an optional peer of `@tasos/react` and `@tasos/astro`, as `@tasos/diagram` is.

**Spec:** [docs/design-system.md](../design-system.md), and the portfolio's design of the turn (approved 20 December 2026): every letter keeps its place, up to 22° left and right and 12° up and down, nothing by itself after five seconds, one still frame under reduced motion. React and Astro only.

## Global Constraints

- Plan 8's conventions hold: `data-part`, `className`/`class`, `:where()` rules, layout rules under `:not(tds-layout tds-layout)`, made-up case content.
- Nobody's portrait is in the repository. Cases and tests draw the ring and a made-up bust, generated from ovals.
- `layout`'s golden letters don't change; nor do the ring's pixels under reduced motion.
- The engine's exported names stay. New options are optional.
- Under `prefers-reduced-motion: reduce`: one still frame, facing front.
- The site's screenshots stay identical, in both engines, at every width, light and dark; its portrait tests (start, turn, rest) pass unchanged but for selectors.

## Review Focus

1. **A portrait removed while its letters are still being worked out.** Expected: nothing is drawn and nothing listens. *Test: Task 1, `mountPortrait`'s stop before the first draw.*
2. **A grid with no neck, or of one row** (a ring, a logo). Expected: it draws as before and a turn never throws or tears it. *Test: Task 1, the ring and a single row.*
3. **A page that turns dark while the portrait rests.** Expected: drawn once more in the new colours and weight, then still. *Test: Task 2.*
4. **Two portraits on one page.** Expected: each turns about its own middle; removing one leaves the other. *Test: Task 2.*
5. **Astro's client router leaving and coming back.** Expected: one engine a portrait, none left behind. *Test: Task 2.*

---

### Task 1: The engine

**Files:**
- Create: `packages/portrait/src/turn.ts`, `src/mount.ts`, `test/turn.test.ts`, `test/start.test.ts`, `test/fixtures/bust.ts`, `test/browser/motion.spec.ts` and its page
- Modify: `src/engine.ts`, `src/layout.ts`, `src/element.ts`, `src/index.ts`, `src/types.ts`

**Interfaces — produces:**
```ts
type Grid = { rows: number; cols: number; cells: { r: number; c: number; b: number }[] };
// turn.ts: TURN, TILT, turnModel(g), pose(m, yaw, pitch, out?), aim(…), reachSteps(m), reach(m), streamPositions(m)
type Prepared; // opaque to callers
function preparePortrait(grid: string, words: Words, pause: () => Promise<void>, stop?: () => boolean): Promise<Prepared | null>;
const SETTLE = 5000;
// PortraitOptions gains: prepared?: Prepared; turn?: boolean (default true)
/** Starts a portrait once the page is idle; the returned function stops it, whether or not it has drawn. */
function mountPortrait(canvas: HTMLCanvasElement, options: PortraitOptions): () => void;
```

- [ ] Port the portfolio's unit tests of the turn, the stream positions, the stepped preparation and `ambient` onto the ring and the bust; add the single row. Run `npx vitest run --root packages/portrait`. Expected: FAIL, no such exports.
- [ ] Port `turn.ts` and the letters; `layout` is the letters the grid holds, unchanged. A test holds the two to each other: the letters over every cell a turn reaches, less those outside the face, are `layout`'s. Expected: PASS, golden included.
- [ ] Browser tests, with motion on: the bust turns toward the pointer, right and left, and faces front when it leaves; it is still by `SETTLE` and draws nothing after; `turn: false` never turns, nor sways on a touch screen; reduced motion draws one frame; `mountPortrait` stopped at once draws nothing. Expected: FAIL, then PASS once the engine is ported. The element starts through `mountPortrait`; its tests pass unchanged. Commit.

### Task 2: WordPortrait, in React and Astro

**Files:**
- Create: `packages/react/src/WordPortrait.tsx`, `WordPortrait.module.css`; `packages/astro/src/WordPortrait.astro`; `packages/cases/src/word-portrait.ts`; both stories; `test/twins/portrait.spec.ts`; an Astro page and a React probe
- Modify: the packages' indexes and peers, `handBuiltOnly`, `test/twins/css.ts`, README's install lines

**Interfaces — produces:**
```ts
type WordPortraitProps = {
  grid: string; words: Words;
  /** What a screen reader hears. */ label: string;
  /** Its strength at rest, 0 to 1. Default 1. */ light?: number;
  /** A picture of it at rest, shown until it draws: an <img>. Astro: the slot "still". */ still?: ReactNode;
  /** Listens for the pointer in place of the figure: the closest ancestor this selector matches. */ within?: string;
  /** Whether the head turns. Default true. */ turn?: boolean;
} & figure props;
```
Parts: `word-portrait` (the figure, `data-drawn` after the first frame), `word-portrait-still`, `word-portrait-canvas`. The letters' weight: `--weight-regular`, and `--weight-light` in dark.

- [ ] Cases: the ring, and the bust at `light` 0.6. Twins and resets see them, once `[data-drawn]` is there, and a canvas with nothing on it fails: two undrawn portraits must not count as the same pixels. Expected: FAIL, no such part.
- [ ] Build both. Astro carries the grid and the words in escaped `data-` attributes, never in a script. React starts again only when the grid's or the words' content changes. Expected: the same pixels in each.
- [ ] `portrait.spec.ts`, each in both: the still shows until the first frame; the page turning dark draws it again; `within` lights the words from the ancestor; two on a page are independent; a word holding `</script>` is drawn as a word; a parent drawn again doesn't replay the opening (React); Astro's router leaves none behind. Commit.

### Task 3: Release v0.11.0

- [ ] README, release notes, versions. Full build, lint, types, units, script tests, smoke, release rules.
- [ ] Fresh review of the branch; one fix pass, each fix test-first. Pull request, checks, merge, tag, release files.

### Task 4: The site

- [ ] In the portfolio: the 0.11.0 packages; `AsciiPortrait` becomes the site's data and place around `WordPortrait`; `ascii-portrait.ts` and `portrait-turn.ts` go. The tests about the owner's own grid and words stay, on the package's functions; the rest live here now. `render-portrait-stills.mjs` draws the same bytes. The site's wrapper stays a client component that imports its own data, so the grid isn't written into the page's HTML, and holds the scroll's motion in an element of its own.
- [ ] Every picture identical; full browser and unit suites; the home page the same with JavaScript off, light and dark, phone and wide; the engine's code on the home page only; home page speed no worse. Pull request, checks, merge, deploy, live check.
