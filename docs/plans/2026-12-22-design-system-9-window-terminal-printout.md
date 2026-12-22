# Design system, plan 8: the window, the printout and the Terminal — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the three interactive organisms by hand in React and in Astro, with the same pixels and the same behaviour in both. Release v0.10.0, then switch the live site to them with nothing changed to the eye.

**Architecture:**
- **One shape for shared behaviour: a store.** `createWindow` and `createTerminal`, in `@tasos/behaviour`, hold the state and offer `get`, `subscribe` and `attach`. A store never writes an attribute a view also draws. React draws from `useSyncExternalStore`; Astro's `<script>` subscribes and applies the state to the server's HTML.
- **The window's frame is its own.** It doesn't hold `TitleBar` or `Lights`: its bar is another height, its lights are filled and are buttons, and an organism never restyles a held part.
- **The printout is data,** as the diagram is. Its types live in `@tasos/behaviour`.
- **Astro's Terminal draws new turns from templates:** the server renders `<template>`s holding the real `Message`, `Result` and `Status` parts; the script clones them and fills them with `textContent`, never `innerHTML`.

**Tech Stack:** as plan 7, with no new dependency.

**Spec:** [docs/design-system.md](../design-system.md): milestone 4, "How interactive parts are built", and "The first sort of the inventory". React and Astro only, as its non-goals say.

## Global Constraints

- Plans 3 to 7 hold: `data-part` on every root and named part; `className`/`class`; content as slots, data as props; made-up case content; layout rules `:where(…):not(tds-layout tds-layout)`, looks bare `:where(…)`, borders as longhands; no rule names another part's class or `data-part`.
- Every number comes from tokens that exist today: `terminal.window`, `terminal.wideFrom`, `terminal.typing`, `claude.think`. No token is added.
- State attributes keep the site's names: `data-mode`, `data-corner`, `data-start`, `data-anim`, `data-moving`, `data-light`, `data-grip`.
- Markers: a root passes other attributes through, so the site keeps `data-window` and `data-printout`. The site's `[data-bar]` and `[data-body]` become `[data-part="window-bar"]` and `[data-part="window-body"]`. `[data-title]` stays, on the site's own title content.
- The window's face comes from its own properties, with neutral defaults: `--window-bg` (`var(--color-paper)`), `--window-rule` (`var(--color-ink)`), `--window-title` (`var(--color-muted)`). The site maps its flipped colours onto them.
- What stays the site's: the desk under its nav, saved state and its reader, the room kept at the page's end, the clock, weather, welcome and page name, the circle, the tab's icon, the greeting, the answers, the question log, the nudge, the message questions, and links' colour inside the window.
- The plan, cases and notes name none of the site's answers, handlers or endpoints.
- The site's screenshots stay identical, in both engines, at every width, light and dark.

## Review Focus

1. **A drag or resize the system interrupts** (a call, a lost pointer). Expected: it ends there; the window doesn't follow the pointer afterwards. *Test: Task 1, `pointercancel` and `lostpointercapture`.*
2. **A screen smaller than the window's saved place.** Expected: it is moved the least it takes, or goes back to its corner. *Test: Task 1, `fitBox`.*
3. **A second line sent while the first still thinks.** Expected: two turns, each with its own answer, in the order asked. *Test: Task 3.*
4. **Enter that commits an input method's words.** Expected: nothing is sent. *Test: Task 3, `isComposing` and key code 229.*
5. **A reply or a question holding HTML.** Expected: drawn as text in both frameworks. *Test: Task 3.*

---

### Task 0: Parts built by hand only

**Files:** Modify `packages/cases/src/index.ts`, `storybook/compiled/stories.mjs`, `test/twins/stories.test.ts`; and any compiled test that walks every case.

**Interfaces:** Produces `handBuiltOnly: readonly Part[]` in `@tasos/cases`, empty until Task 1 adds `window`, Task 2 `printout`, Task 3 `terminal`.

- [ ] Change the test: the compiled Storybooks' names are every part except `handBuiltOnly`, and no part is in both `handBuiltOnly` and `compiled`. Run `npx vitest run test/twins/stories.test.ts`. Expected: FAIL, no such export.
- [ ] Add the list; `stories.mjs` leaves its parts out. Run again, with `test/compiled`. Expected: PASS. Commit.

### Task 1: The window

**Files:**
- Create: `packages/behaviour/src/window.ts`, `packages/behaviour/test/window.test.ts`; `packages/react/src/Window.tsx`, `Window.module.css`; `packages/astro/src/Window.astro`; `packages/cases/src/window.ts`; both stories; `test/twins/window.spec.ts`; an Astro page `windows.astro` and a React probe `window`
- Modify: the packages' indexes, both twin pages, `packages/cases/frame.css`, `test/twins/css.ts` (new properties)

**Interfaces — produces:**
```ts
type WindowMode = "open" | "folded" | "zoomed" | "closed";
type Box = { left: number; top: number };
type Size = { cols: number; rows: number };
type Desk = { left: number; top: number; width: number; height: number };
type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type WindowState = { mode: WindowMode; box: Box | null; size: Size; moving: boolean; folding: boolean };
fitBox(box: Box, width: number, height: number, desk: Desk): Box | null;
resizeTo(edge: Edge, start: Desk, delta: { x: number; y: number }, cell: number, chrome: number, desk: Desk): { size: Size; box: Box };
createWindow(options?: { mode?: WindowMode; size?: Size; box?: Box | null; desk?: () => Desk }): WindowStore;
type WindowStore = {
  get(): WindowState; subscribe(listener: () => void): () => void;
  go(mode: WindowMode): void; fold(): void; zoom(): void;
  restore(saved: Pick<WindowState, "mode" | "box" | "size">): void;
  attach(root: HTMLElement): () => void;
};
```
- `get()` returns the same object until something changes. `attach` finds the bar, body, grips and cell by `data-part` inside `root`; it drags, resizes, refits on `resize`, takes Esc while zoomed unless `defaultPrevented`, and keeps the page still while zoomed. The default desk is the screen.
- `folding` is true for `terminal.window.fold` + 50 ms. Below `wideFrom` a drag moves only up and down, and there is no resizing.
- React: `Window({ store?, title, end?, tab?, tabLabel, corner = "left", phoneStart = "window", className, children, ...rest })`. Without `store` it makes its own. `title`, `end` (after the lights, in the bar's far corner) and `tab` (the closed window's tab) are slots; a `tabProps` record goes on the tab's button.
- Astro: `<Window title-label corner phoneStart>` with slots `title`, `end`, `tab`. Its script keeps the store on the root under `Symbol.for("tasos.window")`, and tells the page `tds:window` (`detail`: the state) on each change.
- Parts: `window`, `window-bar`, `window-light`, `window-title`, `window-body`, `window-grip`, `window-cell`, `window-tab`. Buttons are named "Close", "Minimise"/"Unfold", "Full screen"/"Exit full screen".
- The focus follows a visitor's move only: into the window's field when it opens or fills the screen, to the tab when it closes, nowhere when it folds.
- Rules: the site's `hero-window.module.css` without `.circle`, `.crumbs`, `.where`, `.clock`, `.sky`, `.folder`, `.unset`, `.greeting`, `.app` and `.body a`.

**Cases** (`around`: a frame with `contain: layout` and a height, so a fixed window stays in its picture): `open`, `right`, `folded`, `zoomed`, `closed`, `long-title`, `phone` (375px), `dark`.

- [ ] **Unit tests first:** `fitBox` (inside, over each edge, too big → null); `resizeTo` (each edge keeps the opposite one still, whole cells, never under `min`, never past the desk); a drag clamps to the desk; `pointercancel` and `lostpointercapture` end it; `go`, `fold` and `zoom` from every mode; `get` is stable; `attach` twice returns the same detach. Run `npm test --workspace packages/behaviour`. Expected: FAIL.
- [ ] Write `window.ts`. Expected: PASS.
- [ ] **Twins:** the cases, and `window.spec.ts` for both frameworks: the lights' names and 24px targets; drag; resize from a corner to whole cells; fold and unfold interrupted halfway; full screen, Esc back; close to the tab and back, with the focus; a phone's window drags upright only; axe. Expected: FAIL, then PASS once both views are written.
- [ ] Lint, typecheck, unit tests, this part's twins and resets. Commit.

### Task 2: The printout

**Files:** Create `packages/behaviour/src/printout.ts` (types and `isPage`), `packages/react/src/Printout.tsx` + CSS, `packages/astro/src/Printout.astro`, `packages/cases/src/printout.ts`, both stories, `test/twins/printout.spec.ts`. Modify the indexes and twin pages.

**Interfaces — produces:** `Bit`, `LinkLine`, `Block` and `PrintoutSpec`, with the site's field names (`src/lib/printouts.ts`), where a project's type is any `string`:
- `Bit`: words, or one of `{ type }`, `{ ansi }`, `{ muted }`, `{ strong }`, `{ code }`, `{ glyph }`, `{ link, href }`, `{ show, label }`;
- `PrintoutSpec = { page: string; title: string; kind?: string; sub: Bit[]; body: Block[] }`;
- `isPage(href: string): boolean`: true for "/work/" and "/work/a/#how", false for "/a.pdf" and full addresses.

React: `Printout({ spec, pageLink, onShow, className, ...rest })`; `pageLink` is the component a page here is linked with (`Link` by default); `onShow(page, label, event)`. Astro: `<Printout spec>`; a name picked is told as a bubbling `tds:show` (`detail: { page, label }`). A full address opens in a new tab and says so; a file is a plain link; a `download` stays one.

**Cases:** `plain`, `lists`, `details`, `links`, `picks`, `kind`, `dark`. All made up.

- [ ] Tests first: `isPage`; in the twins, the body is `aria-live="off"`, lists are lists, picking a name tells the page, and an outside link says it opens in a new tab. Expected: FAIL, then PASS. Lint, typecheck, this part's twins and resets. Commit.

### Task 3: The Terminal

**Files:** Create `packages/behaviour/src/terminal.ts` + test, `packages/react/src/Terminal.tsx` + CSS, `packages/astro/src/Terminal.astro`, `packages/cases/src/terminal.ts`, both stories, `test/twins/terminal.spec.ts`. Modify the indexes and twin pages.

**Interfaces — produces:**
```ts
type Turn<R> = { id: number; question: string; word?: string; reply?: R };
type Ask<R> = (line: string) => R | Promise<R | null> | null;
createTerminal<R>(options: {
  ask: Ask<R>; word: () => string; lost: R;
  think?: { min: number; max: number }; now?: () => number; random?: () => number;
}): TerminalStore<R>;
type TerminalStore<R> = {
  get(): readonly Turn<R>[]; subscribe(listener: () => void): () => void;
  send(line: string): void;
  think(question: string, reply: R | Promise<R | null>, word?: string): number;
  add(question: string, reply: R): number;
  update(id: number, reply: R): void; remove(id: number): void; clear(): void;
  restore(turns: readonly Turn<R>[]): void;
};
attachPrompt(field: HTMLTextAreaElement, options: { send: (line: string) => void; history?: boolean }): () => void;
followLog(scroller: HTMLElement, log: HTMLElement): () => void;
typeSuggestions(options: { words: readonly string[]; show: (typed: string) => void }): () => void;
growField(field: HTMLTextAreaElement): void;
```
- `ask` runs inside `send`, at once, so a tab it opens still counts as the visitor's move. `null` draws no turn. A promise draws the thinking turn straight away; if it comes to `null` the turn goes, and if it fails the turn answers `lost`. The pause is `think.min` to `think.max`, measured from the moment of asking.
- Ids never repeat, even for two turns in the same millisecond.
- `attachPrompt`: Enter sends, Shift+Enter is a new line, an input method's Enter does nothing. `history` (off by default) recalls sent lines with ↑ on the field's first line and ↓ on its last, and gives back the unsent draft.
- `followLog` keeps the prompt in view as the log grows; a last turn holding a printout taller than the scroller shows from its first line.
- `typeSuggestions` types each word once at `terminal.typing` and rests on the last; under reduced motion it shows the first, still.

React: `Terminal({ store, drawReply, intro?, logLabel = "Answers", live?, prompt, instead?, status?, className })`; `prompt = { label, name, suggestions?, describedBy?, history?, onFocus? }`. `live` is drawn at the end of the log, `instead` takes the prompt's place, `status` is the last line. Without `drawReply` a reply is `TerminalReply = { text: string; tone?: Tone; links?: { label: string; href: string }[] }`.

Astro: `<Terminal label logLabel suggestions history turns>` with slots `intro`, `instead` and `status`; it draws `TerminalReply`s. Sending dispatches a cancelable `tds:ask` with `detail: { line, reply(r) }`; `reply` is called in the listener with a reply, a promise or `null`. With no listener, the prompt's form is sent as a search form is.

**Cases:** `empty`, `answered`, `thinking`, `links`, `long`, `instead`, `phone`, `dark`; plus `in-window` on the behaviour pages only, a Terminal inside a Window.

- [ ] **Unit tests first**, on fake time: each bullet above; Review Focus 3, 4 and 5. Expected: FAIL, then PASS.
- [ ] **Twins** for both frameworks: ask and be answered from the keyboard; the log is polite and named; a thinking word spins, and stops once answered; `<b>` in a question and a reply is drawn as text; ↑ and ↓; the log follows; a page brought by Astro's router works; axe. Expected: FAIL, then PASS.
- [ ] Lint, typecheck, unit tests, this part's twins and resets. Commit.

### Task 4: Release v0.10.0

- [ ] The README: the three organisms, their stores, "React and Astro only for now". The notes: `docs/release-notes/v0.10.0.md`. Every version to 0.10.0.
- [ ] `node scripts/release-rules.mjs v0.10.0`, then the whole suite once, as a cut run leaves its servers behind. Expected: all pass.
- [ ] One fresh review of the branch; one fix pass, each fix with a test that failed first. Pull request, checks, merge, tag.

### Task 5: The site wears them, and goes live

Three commits, so each can be taken back alone: window, printout, Terminal.

- [ ] **Window:** `HeroWindow` makes the store with its own desk, restores and saves it, and passes its title, circle and tab. Its CSS keeps only what the list above leaves the site.
- [ ] **Printout:** `Printed` passes the spec, `SectionLink` and `onShow` through. `printouts.ts` takes its types from the package.
- [ ] **Terminal:** `CommandLine` makes the store, with `history` off, and keeps its answers, nudge and message questions, drawn through `drawReply`, `live` and `instead`.
- [ ] After each: lint, types, unit tests, build, the browser tests that name the window, the Terminal or a printout. After the last: every browser test and `npm run test:visual`. Expected: every picture identical. A shot that changes is fixed in the site or the system, never in the baseline.
- [ ] Pull request, checks, merge; deploy from main, tagged; checked live in both engines, light and dark.
