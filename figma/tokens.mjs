// This design system's tokens as Figma variables. They are kept in TypeScript, where one token names another
// (kind.website is ansi.blue) and some have no CSS name (the breakpoints, the Terminal window's columns), so they are
// read from there and not from the stylesheet. Every entry ends as a variable, or in `skipped` with its reason; a test
// counts both, and holds each value to the one the stylesheet gives its name.
import { COLOUR } from "../.claude/skills/figma-design-system/scripts/read-tokens.mjs";
import { fontFirst, translate } from "../.claude/skills/figma-design-system/scripts/translate.mjs";

/** @typedef {import("@tasos/tokens").Tokens} Tokens */
/** @typedef {import("../.claude/skills/figma-design-system/scripts/kit-format.mjs").Variable} Variable */
/** @typedef {import("../.claude/skills/figma-design-system/scripts/kit-format.mjs").Skipped} Skipped */
/** @typedef {import("../.claude/skills/figma-design-system/scripts/kit-format.mjs").Collection} Collection */

/** Every entry of the tokens, as its path: "gutter.1.start". @param {unknown} tokens @param {string} [path] @returns {string[]} */
export const leavesOf = (tokens, path) =>
  typeof tokens === "object" && tokens !== null ? Object.entries(tokens).flatMap(([k, v]) => leavesOf(v, path ? `${path}.${k}` : k)) : [path ?? ""];

/** @param {string} name labelSize is label-size, as in CSS */
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const LIGHT = "Colour light";
const DARK = "Colour dark";
const SIZE = "Size and type";
const GAP = ["GAP"];
const BOX = ["WIDTH_HEIGHT"];
const LINE = ["STROKE_FLOAT"];
const CORNER = ["CORNER_RADIUS"];
const TEXT = ["FONT_SIZE"];
const LEADING = ["LINE_HEIGHT"];
const FONT = ["FONT_FAMILY"];
const WORDS = ["TEXT_CONTENT"];
/** Nothing in Figma can be tied to it: it is there to be read. */
const NOWHERE = /** @type {string[]} */ ([]);

/** What a colour's name doesn't say, or says wrongly. @type {Record<string, string>} */
const ABOUT = {
  blue: "Black in the light theme, for all its name: the old brand blue, gone from every page.",
  ink: "Every word and most lines.",
  paper: "The page, and what sits on it.",
  white: "White in the light theme; in the dark one it is #181818, the same as paper.",
  action: "The one action colour: hovered and focused links, and the main action. The colour of letters, never a block.",
  rule: "A window's outline.",
  lime: "A mid grey, for all its name.",
  desk: "The desktop around the terminal window.",
  muted: "Second lines, lights and lane names.",
  "ink-5": "A tint over paper: a person's box in a diagram.",
  "blue-5": "A tint over paper: the focus's box in a diagram.",
  "ink-60": "A person's outline in a diagram.",
};

/**
 * @param {Tokens} t
 * @returns {{ variables: Variable[], skipped: Skipped[] }}
 */
export function ownTokens(t) {
  /** @type {Variable[]} */
  const variables = [];
  /** @type {Skipped[]} */
  const skipped = [];

  /**
   * @param {Collection} collection @param {string} name @param {string} from @param {string | number} code
   * @param {{ css?: string, about?: string, scopes?: string[], link?: string, value?: Variable["value"], at?: { size: number, line: number } }} [more]
   */
  const add = (collection, name, from, code, { css, about = "", scopes = COLOUR, link, value, at } = {}) => {
    const v = link ? { link: `${collection}/${link}` } : (value ?? translate(String(code), { round: true, ...at }));
    if (Array.isArray(v)) throw new Error(`${from} is several numbers: give each a variable of its own.`);
    const type = collection !== SIZE ? "COLOR" : typeof v === "number" ? "FLOAT" : "STRING";
    variables.push({ key: `${collection}/${name}`, collection, name, type, value: v, css: css ?? null, code, from, about, scopes });
  };
  /** @param {string} from @param {string | null} css @param {string} reason */
  const skip = (from, css, reason) => void skipped.push({ from, css, reason });
  /** @param {string} name @param {string} from @param {string | number} code @param {string[]} scopes @param {string} [css] @param {string} [about] */
  const size = (name, from, code, scopes, css, about) => add(SIZE, name, from, code, { scopes, css, about });

  // Colours: the light theme's, then the dark one's, the same names in the same order.
  const night = /** @type {Record<string, string>} */ (t.dark);
  for (const [k, v] of Object.entries(t.color)) {
    add(LIGHT, `color/${k}`, `color.${k}`, v, { css: `--color-${k}`, about: ABOUT[k] });
    add(DARK, `color/${k}`, k in night ? `dark.${k}` : `color.${k}`, night[k] ?? v, { css: `--color-${k}`, about: ABOUT[k] });
  }
  skip("dark.action", "--action-on-dark", "The same value as color/action in Colour dark.");
  add(LIGHT, "focus/color", "focus.color", t.focus.color, { css: "--focus-color", about: "The ring the keyboard shows." });
  add(DARK, "focus/color", "dark.ink", t.dark.ink, { css: "--focus-color", about: "The ring the keyboard shows.", link: "color/ink" });
  for (const [k, c] of Object.entries(t.ansi)) {
    add(LIGHT, `ansi/${k}`, `ansi.${k}.light`, c.light, { css: `--ansi-${k}` });
    add(DARK, `ansi/${k}`, `ansi.${k}.dark`, c.dark, { css: `--ansi-${k}` });
    skip(`ansi.${k}.dark`, `--ansi-${k}-on-dark`, `The same value as ansi/${k} in Colour dark.`);
  }
  for (const [k, name] of Object.entries(t.kind)) {
    for (const c of [LIGHT, DARK]) add(/** @type {Collection} */ (c), `kind/${k}`, `kind.${k}`, name, { css: `--kind-${k}`, link: `ansi/${name}`, about: k === "award" ? "The word after the kinds of a project that won an award." : "A kind of project, in the colour of its name." });
    skip(`kind.${k}`, `--kind-${k}-on-dark`, `The same value as kind/${k} in Colour dark.`);
  }
  // The Terminal window is the page's opposite: it wears its dark face on the light page.
  const face = t.terminal.window;
  for (const k of /** @type {const} */ (["bg", "rule", "title"])) {
    add(LIGHT, `terminal/window/${k}`, `terminal.window.dark.${k}`, face.dark[k], { about: "The Terminal window is the page's opposite: dark on the light page." });
    add(DARK, `terminal/window/${k}`, `terminal.window.light.${k}`, face.light[k], { about: "The Terminal window is the page's opposite: light on the dark page." });
  }
  const same = "The same in both themes.";
  for (const c of /** @type {Collection[]} */ ([LIGHT, DARK])) {
    add(c, "focus/color-on-blue", "focus.colorOnBlue", t.focus.colorOnBlue, { css: "--focus-color-on-blue", about: same });
    for (const [k, v] of Object.entries(t.window)) add(c, `window/${k}`, `window.${k}`, v, { css: `--window-${k}`, about: `${same} A drawn app's lights, never the site's own.` });
  }

  // Sizes and type.
  for (const [k, v] of Object.entries(t.weight)) size(`weight/${k}`, `weight.${k}`, v, ["FONT_WEIGHT"], `--weight-${k}`);
  for (const [k, v] of Object.entries(t.space)) size(`space/${k}`, `space.${k}`, v, GAP, `--space-${k}`);
  for (const [k, v] of Object.entries(t.radius)) size(`radius/${k}`, `radius.${k}`, v, CORNER, `--radius-${k}`);
  size("type/body/size", "type.body.size", t.type.body.size, TEXT, "--type-body-size");
  size("type/body/line", "type.body.line", t.type.body.line, LEADING, "--type-body-line");
  skip("type.body.size", "--field-scale", "Worked out from the body's size, for a phone's text fields only.");
  size("font/mono", "font.mono", t.font.mono, FONT, "--font-mono");

  /**
   * A value for each screen width: a variable each, named by the width it starts at. One width needs no name.
   * @param {string} group @param {string} from @param {readonly Record<string, number>[]} steps @param {Record<string, { css: string, scopes: string[] }>} fields
   */
  const steps = (group, from, steps, fields) => {
    steps.forEach((s, i) => {
      for (const [f, { css, scopes }] of Object.entries(fields)) size([group, f, ...(steps.length > 1 ? [s.minWidth] : [])].join("/"), `${from}.${i}.${f}`, s[f], scopes, css);
      skip(`${from}.${i}.minWidth`, null, steps.length > 1 ? `The width itself is in the names: ${group}/…/${s.minWidth}.` : "One value for every width, so the width has no variable.");
    });
  };
  steps("type/display", "type.display", t.type.display, { size: { css: "--type-display-size", scopes: TEXT }, line: { css: "--type-display-line", scopes: LEADING } });
  steps("gutter", "gutter", t.gutter, { start: { css: "--gutter-start", scopes: GAP }, end: { css: "--gutter-end", scopes: GAP } });
  steps("cards", "cards", t.cards, { columns: { css: "--cards-columns", scopes: NOWHERE } });

  for (const [k, v] of Object.entries(t.breakpoint)) size(`breakpoint/${k}`, `breakpoint.${k}`, v, BOX);
  size("focus/width", "focus.width", t.focus.width, LINE, "--focus-width");
  size("focus/offset", "focus.offset", t.focus.offset, NOWHERE, "--focus-offset", "How far the ring sits from what it's round. Figma can't tie a layer's place.");

  const { dash, ...diagram } = t.diagram;
  /** @type {Partial<Record<keyof typeof diagram, string[]>>} */
  const places = { line: LINE, hairline: LINE, radius: CORNER, labelSize: TEXT, labelLine: LEADING, chipLine: LEADING, pad: GAP };
  for (const [k, v] of Object.entries(diagram)) size(`diagram/${kebab(k)}`, `diagram.${k}`, v, places[/** @type {keyof typeof diagram} */ (k)] ?? BOX, `--diagram-${kebab(k)}`);
  several(["on", "off"], "diagram/dash", "diagram.dash", dash, "--diagram-dash", "Figma can't tie a line's dashes.");

  const tm = t.terminal;
  size("terminal/wide-from", "terminal.wideFrom", tm.wideFrom, BOX);
  for (const k of /** @type {const} */ (["inset", "radius", "border"])) {
    const scopes = { inset: GAP, radius: CORNER, border: LINE }[k];
    size(`terminal/${k}/0`, `terminal.phone.${k}`, tm.phone[k], scopes, `--term-${k}`);
    size(`terminal/${k}/${tm.wideFrom}`, `terminal.wide.${k}`, tm.wide[k], scopes, `--term-${k}`);
  }
  size("terminal/bar", "terminal.bar", tm.bar, BOX, "--term-bar");
  size("terminal/light", "terminal.light", tm.light, BOX, "--term-light");
  size("terminal/light-gap", "terminal.lightGap", tm.lightGap, GAP, "--term-light-gap");
  size("terminal/title/size", "terminal.title.size", tm.title.size, TEXT, "--term-title-size");
  size("terminal/title/line", "terminal.title.line", tm.title.line, LEADING, "--term-title-line");
  // A width in letters or a height in lines is a number for each size of text it is used at: the page's and the window's.
  for (const at of [t.type.body, tm.window]) {
    const letters = { at, scopes: BOX, about: `At ${at.size}px text.` };
    add(SIZE, `terminal/cursor/width/${at.size}`, "terminal.cursor.width", tm.cursor.width, { ...letters, css: "--term-cursor-width" });
    add(SIZE, `terminal/cursor/height/${at.size}`, "terminal.cursor.height", tm.cursor.height, { ...letters, css: "--term-cursor-height" });
    add(SIZE, `claude/indent/${at.size}`, "claude.indent", t.claude.indent, { ...letters, scopes: GAP, css: "--claude-indent" });
  }
  size("terminal/cursor/blink", "terminal.cursor.blink", tm.cursor.blink, NOWHERE, "--term-blink", "Milliseconds.");
  for (const [k, v] of Object.entries(tm.typing)) size(`terminal/typing/${k}`, `terminal.typing.${k}`, v, NOWHERE, undefined, "Milliseconds.");
  add(SIZE, "terminal/prompt", "terminal.prompt", tm.prompt, { value: tm.prompt, scopes: WORDS, css: "--term-prompt" });

  const w = tm.window;
  size("terminal/window/columns", "terminal.window.cols", w.cols, NOWHERE, undefined, "Letters across.");
  size("terminal/window/rows", "terminal.window.rows", w.rows, NOWHERE, undefined, "Lines down.");
  size("terminal/window/min-columns", "terminal.window.min.cols", w.min.cols, NOWHERE, undefined, "The fewest it can be made.");
  size("terminal/window/min-rows", "terminal.window.min.rows", w.min.rows, NOWHERE, undefined, "The fewest it can be made.");
  const own = /** @type {const} */ ({ size: TEXT, line: LEADING, padX: GAP, padY: GAP, bar: BOX, radius: CORNER, inset: GAP, fold: NOWHERE });
  for (const k of /** @type {(keyof typeof own)[]} */ (Object.keys(own))) size(`terminal/window/${kebab(k)}`, `terminal.window.${k}`, w[k], [...own[k]], `--win-${kebab(k)}`);
  skip("terminal.window.size", "--win-field-scale", "Worked out from the window's text size, for a phone's text field only.");
  const loaded = [String(translate(t.font.mono)).toLowerCase()];
  add(SIZE, "terminal/window/font", "terminal.window.font", w.font, { value: String(translate(fontFirst(w.font, { loaded }) ?? w.font)), scopes: FONT, css: "--win-font", about: "JetBrains Mono here; a Mac's own Terminal font comes first in Safari." });
  skip("terminal.window.titleFont", "--win-title-font", "It names the Mac's own font, which a file for everyone can't use.");

  for (const [k, v] of Object.entries(t.claude.glyph)) add(SIZE, `claude/glyph/${k}`, `claude.glyph.${k}`, v, { value: v, scopes: WORDS, css: `--glyph-${k}` });
  t.claude.spinner.frames.forEach((_, i) => skip(`claude.spinner.frames.${i}`, null, "A frame of a moving star: Figma has no variable for a list."));
  size("claude/spinner/interval", "claude.spinner.interval", t.claude.spinner.interval, NOWHERE, undefined, "Milliseconds.");
  for (const [k, v] of Object.entries(t.claude.think)) size(`claude/think/${k}`, `claude.think.${k}`, v, NOWHERE, undefined, "Milliseconds.");
  size("hero/max", "hero.max", t.hero.max, BOX, "--hero-max");
  const { ease, ...times } = t.motion;
  for (const [k, v] of Object.entries(times)) size(`motion/${k}`, `motion.${k}`, v, NOWHERE, `--motion-${k}`, "Milliseconds.");
  several(["x1", "y1", "x2", "y2"], "motion/ease", "motion.ease", ease, "--motion-ease", "The curve's four numbers, in order.");

  return { variables, skipped };

  /**
   * A value of several numbers: a variable for each.
   * @param {string[]} names @param {string} group @param {string} from @param {string} code @param {string} css @param {string} about
   */
  function several(names, group, from, code, css, about) {
    const values = /** @type {number[]} */ (translate(code));
    names.forEach((n, i) => add(SIZE, `${group}/${n}`, from, code, { value: values[i], scopes: NOWHERE, css, about }));
  }
}
