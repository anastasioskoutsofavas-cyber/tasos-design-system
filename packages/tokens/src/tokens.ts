/**
 * Design tokens: the one source for colour, type, space and shape. They render as CSS custom properties (css.ts) and
 * as JSON, so code and docs can't drift. Content is never a token: a window's title, for one, belongs to the site that
 * draws the window.
 */

type Step = { minWidth: number };
type DisplayStep = Step & { size: number; line: number };
type GutterStep = Step & { start: number; end: number };
type CardsStep = Step & { columns: number };

export const tokens = {
  color: {
    // Terminal, black and white only. The old names stay for now so every page follows; roles come next.
    blue: "#000000",
    ink: "#000000",
    paper: "#ffffff",
    white: "#ffffff",
    /**
     * The one action colour, cyan, picked from Claude Code's menu. Highlighting is the colour of the letters, never a
     * block: links, hovered and focused links, the main action. Its dark shade (#61d4d5, the shade picked) is in
     * `dark`. On light pages it is a darker teal than Claude Code's own (#238182), which falls to 4.2:1 on grey cards:
     * this one keeps 5.6:1 on white and 5.1:1 on the cards.
     */
    action: "#1d7374",
    /** Lines: the window's outline, the title bar's floor. */
    rule: "#000000",
    lime: "#8a8a8a",
    /** The desktop around the terminal window. */
    desk: "#ececec",
    /**
     * A Cursor editor pane (Cursor Dark High Contrast): its background, its bars, its text (Cursor Dark's #d6d6dd)
     * and its line numbers (#e4e4e4 at 55% on it). A drawing of a terminal is set in one.
     */
    editor: "#181818",
    "editor-bar": "#141414",
    "editor-text": "#d6d6dd",
    "editor-gutter": "#898989",
    /** Drawings only: second lines, lines and lane names. 7.6:1 on paper; ink-60 is too light on the grey and blue fills. */
    muted: "#666666",
    "white-80": "rgb(255 255 255 / 0.8)",
    "ink-25": "rgb(0 0 0 / 0.25)",
    "ink-60": "rgb(0 0 0 / 0.6)",
    "ink-5": "rgb(0 0 0 / 0.05)",
    "blue-5": "rgb(0 0 0 / 0.04)",
  },
  /** JetBrains Mono's served weights, the three the site draws: the portrait in dark mode, every word, names and headings. */
  weight: {
    /** The portrait's letters in dark mode, and nothing else: light letters on a dark ground look heavier than they are. */
    light: 300,
    /** Every word, page titles included, and the portrait's letters. */
    regular: 400,
    /** Names and headings. */
    bold: 700,
  },
  space: {
    "1": "0.25rem",
    "2": "0.5rem",
    "3": "0.75rem",
    "4": "1rem",
    "6": "1.5rem",
    "8": "2rem",
    "16": "4rem",
    "32": "8rem",
  },
  radius: {
    chip: "0.25rem",
    card: "1rem",
    pill: "24px",
    round: "50%",
  },
  /**
   * A terminal's type: one size for every word of the page (lists, cards, inner pages, footers), the middle ground
   * between the window's 12px and the 16px and more that inner pages often take. Hierarchy comes
   * from colour, the prompt, grey and blank lines, as in a terminal, not from sizes. The hero window keeps its own
   * 12/18 (terminal.window).
   */
  type: {
    body: { size: 14, line: 22 },
    /**
     * A page's title, and a card's symbol: a double-height line, twice the size and the line, as a terminal draws big
     * letters. "alexandroupolis.com" at 28px fits a 375px phone's line.
     */
    display: [{ minWidth: 0, size: 28, line: 44 }] satisfies DisplayStep[],
  },
  /**
   * Page gutters inside the window. From 768px the window sits 16px in from the screen, so the gutter gives those
   * 16px back: a 1024px screen still has the 960px a diagram needs to draw its board.
   * The same on both sides at every width, so every page's content sits in the middle of the window: a gutter of
   * 120px before the content and 48px after it leaves cards off centre. The wide screens' 84px either side gives the
   * content the same room as those two.
   */
  gutter: [
    { minWidth: 0, start: 24, end: 24 },
    { minWidth: 768, start: 16, end: 16 },
    { minWidth: 1280, start: 48, end: 48 },
    { minWidth: 1440, start: 84, end: 84 },
  ] satisfies GutterStep[],
  /**
   * The work as cards, a periodic table of projects: how many to a row at each of the page's own breakpoints, from
   * two on a phone to eight on the widest screens.
   */
  cards: [
    { minWidth: 0, columns: 2 },
    { minWidth: 768, columns: 4 },
    { minWidth: 1280, columns: 6 },
    { minWidth: 1440, columns: 7 },
    { minWidth: 1920, columns: 8 },
  ] satisfies CardsStep[],
  breakpoint: { sm: 479, md: 767, lg: 991, xl: 1280, xxl: 1440, xxxl: 1920 },
  // Ink on light backgrounds (16:1 on paper); white on a dark panel, where ink would not show.
  focus: { width: "2px", offset: "2px", color: "#000000", colorOnBlue: "#ffffff" },
  /** The site's one font, JetBrains Mono (self-hosted, see globals.css), with system monos behind it. */
  font: { mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
  /**
   * The diagram language. A wide diagram is a `width` px board of lanes, their names in a `lane` px column.
   * A box is `box` px tall, `tags` more with a tag row; a lane is its tallest box with `pad` px above and below.
   * Lines are `line` px muted ink, dashed `dash` when they record rather than flow, with `arrow` px heads.
   * Its small type: tags, kinds, labels and lane names `labelSize` px on a `labelLine` px line; a chip's name on a
   * `chipLine` px line.
   */
  diagram: {
    width: 960,
    lane: 96,
    pad: 24,
    box: 60,
    tags: 20,
    line: 1.5,
    hairline: 1,
    dash: "5 4",
    radius: 6,
    arrow: 8,
    labelSize: 11,
    labelLine: 16,
    chipLine: 20,
  },
  /** A drawn app window's close, minimise and zoom lights, so the terminal reads as a real one. Never the site's own UI. */
  window: { close: "#ff5f57", minimise: "#febc2e", zoom: "#28c840" },
  /**
   * The terminal window the site sits in. Phones: the window is the screen (no margin, corners or outline).
   * From `wideFrom` px: a window `inset` px in from the browser's edges on the desk, `radius` corners, a `border` outline.
   */
  terminal: {
    wideFrom: 768,
    phone: { inset: 0, radius: 0, border: 0 },
    wide: { inset: 16, radius: 10, border: 1 },
    bar: 44,
    light: 12,
    lightGap: 8,
    title: { size: 13, line: 16 },
    /** The command line's cursor: a block a character wide and a line tall, as Terminal's block cursor. */
    cursor: { width: "1ch", height: "1lh", blink: "1.06s" },
    /** The command line types its suggestions at `type` ms a letter, waits `hold` ms, then clears them. */
    typing: { type: 70, hold: 1600 },
    prompt: "~ %",
    /**
     * The hero's own Terminal window, over the portrait: `cols` × `rows` cells of `size`/`line` px in Terminal's
     * own font (SF Mono in Safari, JetBrains Mono elsewhere), padded `padX`/`padY`. It drags by its title bar
     * and resizes to whole cells, never below `min`. It is the page's opposite: `dark` on the light page, `light`
     * (Terminal's Basic white) on the dark one.
     */
    window: {
      cols: 64,
      // The greeting, the tip and what the question log keeps (a line each), the prompt and the status line.
      rows: 13,
      min: { cols: 30, rows: 8 },
      size: 12,
      line: 18,
      padX: 14,
      padY: 10,
      bar: 32,
      radius: 16,
      inset: 48,
      /** How long the window takes to fold up under its title bar, in ms; the Dock tab rises as long. */
      fold: 180,
      // Terminal's font is SF Mono: only Safari can reach it (ui-monospace), so the rest get the site's JetBrains Mono.
      font: 'ui-monospace, "SF Mono", "JetBrains Mono", monospace',
      // macOS sets a window's title in SF Pro bold 13/16 (the "Headline" style), at 85% of black or white.
      titleFont: '700 13px/16px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
      dark: { bg: "#1e1e1e", rule: "rgb(255 255 255 / 0.14)", title: "rgb(255 255 255 / 0.85)" },
      light: { bg: "#ffffff", rule: "rgb(0 0 0 / 0.1)", title: "rgb(0 0 0 / 0.85)" },
    },
  },
  /**
   * Claude Code's colours: `dark` as it draws them in a dark terminal (on the terminal's dark face and in dark mode), `light`
   * the same hue darkened to pass 4.5:1 on white. Highlighting is the colour of the letters, never a block, and a
   * colour always comes with words that say the same thing.
   */
  ansi: {
    purple: { light: "#8700ff", dark: "#af87ff" },
    green: { light: "#3d8331", dark: "#99d58f" },
    yellow: { light: "#8b7205", dark: "#f9d949" },
    cyan: { light: "#238182", dark: "#61d4d5" },
    pink: { light: "#e20378", dark: "#fd5db1" },
    red: { light: "#ea0021", dark: "#ff6b80" },
    /** Not Claude Code's: the brand blue the links wore until cyan took its place (Dec 2026). Websites wear it. */
    blue: { light: "#2529d8", dark: "#8e90ff" },
    /** Nor this one: an award's own, so that no type of work shares it. */
    orange: { light: "#c44500", dark: "#ff9d4d" },
  },
  /**
   * Project types, each in one of these colours, and always shown with the type's name. Never the action colour,
   * so a type doesn't read as a link: websites, once cyan, wear the blue. An award is written after the types, as one
   * more word, in the orange.
   */
  kind: {
    "ai-pipeline": "purple",
    product: "green",
    "design-system": "yellow",
    website: "blue",
    branding: "pink",
    award: "orange",
  },
  /**
   * The way Claude Code draws itself: ● before a message, ✶ before a status word, ❯ at the prompt, └ before a
   * result (Claude Code's ⎿, which JetBrains Mono lacks), ✓ and ✗ for done and failed. All six are in the font's
   * subset. `indent` is the hanging indent under a glyph.
   */
  claude: {
    glyph: { message: "●", status: "✶", prompt: "❯", result: "└", done: "✓", fail: "✗" },
    indent: "2ch",
    /**
     * While the window thinks, its star spins as Claude Code's does, one frame every `interval` ms. Claude Code's own
     * stars (✢ ✳ ✻ ✽) aren't in JetBrains Mono, so it grows from a dot into the ✶ and back with glyphs that are.
     */
    spinner: { frames: ["·", "+", "*", "✶", "*", "+"], interval: 120 },
    /** How long it thinks before answering, in ms: a random time between the two, two seconds at least (long enough to read the word). */
    think: { min: 2000, max: 2600 },
  },
  /**
   * Dark mode (the visitor's own switch, never the system's): the window is Cursor Dark High Contrast's #181818, its bar and a drawn
   * terminal's ground #141414, text #e4e4e4 and Claude Code's grey #a8a8a8. Each overrides the light colour of the same name.
   */
  dark: {
    paper: "#181818",
    ink: "#e4e4e4",
    white: "#181818",
    blue: "#e4e4e4",
    muted: "#a8a8a8",
    desk: "#000000",
    rule: "rgb(228 228 228 / 0.25)",
    action: "#61d4d5",
    editor: "#141414",
    "editor-bar": "#0f0f0f",
    "ink-25": "rgb(228 228 228 / 0.25)",
    "ink-60": "rgb(228 228 228 / 0.6)",
    "ink-5": "rgb(228 228 228 / 0.06)",
    "blue-5": "rgb(228 228 228 / 0.04)",
  },
  /** The hero is the window's height, up to `max` px; the portrait always fills it. */
  hero: { max: 840 },
  /**
   * How long things move and how long words stay, in ms. Reduced motion takes what moves to 0 in the stylesheet:
   * `page`, `kick` and `rest`. `flash` fades where it is, and `beat` and `message` are time to read, so they stay.
   */
  motion: {
    /** The move from one page to the next. */
    page: 240,
    /** How that move runs: quick at first, then softly to a stop. */
    ease: "cubic-bezier(0.2, 0, 0, 1)",
    /** Something happened here: a light that fades where it is. */
    flash: 220,
    /** What was pressed gives way a little, and comes back. */
    kick: 140,
    /** The pause between two moments, so that the second one is seen. */
    beat: 900,
    /** How long a few passing words stay. A whole sentence stays twice as long. */
    message: 2600,
    /** What moves by itself has come to rest by then. */
    rest: 5000,
  },
} as const;

export type Tokens = typeof tokens;

/** A kind of work, by the name the colour code gives it: "ai-pipeline", "product", "design-system", "website", "branding", "award". */
export type WorkType = keyof Tokens["kind"];

/**
 * Who acts in a diagram, drawn as a box's fill: a step in white, a person in grey, the focus in the blue's lines, what
 * it makes in the main colour's letters and line. Not a colour `Tone`: it names a role, and the role picks the look.
 */
export type DiagramFill = "step" | "person" | "focus" | "outcome";

/** The same shape with every value widened to its kind: a string for each string, a number for each number. */
type Widen<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : { readonly [K in keyof T]: Widen<T[K]> };

/**
 * Tokens of the right shape, whatever their values: what the functions that write tokens take, so a site can write
 * its own colours. A project type still names one of the ANSI colours.
 */
export type TokensShape = Omit<Widen<Tokens>, "kind"> & {
  readonly kind: { readonly [K in keyof Tokens["kind"]]: keyof Tokens["ansi"] };
};
