// One web value to one Figma can take. Figma's variables hold a number, a colour, words or true/false: no units, no
// sums. What can't be said so throws, naming the value, for the caller to list it as skipped.

/** @typedef {import("./kit-format.mjs").Rgba} Rgba */
/** The size and the line height of the text a value is measured by; `round` for a corner's radius. */
/** @typedef {{ size?: number, line?: number, round?: boolean }} At */

/** A root font size: what 1rem is, unless a page changes it. */
const REM = 16;
/** How wide a letter is, against its size, in the monospaced fonts `ch` is used with. JetBrains Mono's is this exactly. */
const LETTER = 0.6;
/** A corner past any box: a circle or a pill, whatever its size. */
export const ROUND = 9999;
/** Fonts that come with a computer or name a kind of font: a file for everyone can't use them. The first few are always there. */
const ALWAYS = /^(system-ui|-apple-system|blinkmacsystemfont|monospace|sans-serif|serif|cursive|fantasy)$/i;
const SYSTEM = /^(ui-[\w-]+|system-ui|-apple-system|blinkmacsystemfont|sf ?(mono|pro|compact).*|new york.*|menlo|monaco|consolas|courier( new)?|segoe ui.*|helvetica.*|arial.*|georgia|times.*|verdana|tahoma|trebuchet.*|lucida.*|calibri|cambria|palatino.*|liberation.*|dejavu.*|monospace|sans-serif|serif|cursive|fantasy)$/i;
/** A list of fonts: each a name in quotes, whatever is in it, or words of any script, none of which starts with a digit. */
const FONT = String.raw`(?:"[^"]*"|'[^']*'|-?[\p{L}_][\p{L}\p{N}\p{M}_-]*(?:\s+-?[\p{L}_][\p{L}\p{N}\p{M}_-]*)*)`;
const FONTS = new RegExp(String.raw`^${FONT}(?:\s*,\s*${FONT})*$`, "u");
/** The kinds of font there are, by CSS's words for them, each with one that Figma has. */
const KINDS = { "sans-serif": "Inter", serif: "Noto Serif", monospace: "Roboto Mono" };
/** The font a person chose for each kind, for lists that start with one that comes with a computer. */
/** @typedef {{ [kind in keyof typeof KINDS]?: string }} Fonts */
/** What stands behind a font put first in a list, and says why it was. No font has these names. */
const CHOSEN = "chosen for Figma";
const LOADED = "loaded by the page";

/**
 * @param {string} css
 * @param {At} [at]
 * @returns {Rgba | number | string | number[]}
 */
export function translate(css, at = {}) {
  const v = css.trim();
  if (!v) throw new Error("The value is empty.");
  const colour = toColour(v);
  if (colour) return colour;
  const words = /^"([^"]*)"$|^'([^']*)'$/.exec(v);
  if (words) return words[1] ?? words[2];
  const curve = /^cubic-bezier\(([^()]+)\)$/.exec(v);
  if (curve) return curve[1].split(",").map(Number);
  if (/^-?[\d.]+( -?[\d.]+)+$/.test(v)) return v.split(" ").map(Number);
  const number = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/.exec(v);
  if (number) return toNumber(Number(number[1]), number[2], at, v);
  if (FONTS.test(v)) return toFont(v);
  throw new Error(`Figma can't work out ${v}.`);
}

/** @param {number} n @param {string} unit @param {At} at @param {string} v */
function toNumber(n, unit, at, v) {
  switch (unit) {
    case "":
    case "px":
    case "ms":
      return n;
    case "rem":
      return n * REM;
    case "s":
      // 1.06 * 1000 is a hair off 1060.
      return Math.round(n * 1e6) / 1e3;
    case "ch":
      if (at.size) return n * LETTER * at.size;
      break;
    case "em":
      if (at.size) return n * at.size;
      break;
    case "lh":
      if (at.line) return n * at.line;
      break;
    case "%":
      if (at.round && n >= 50) return ROUND;
      break;
  }
  throw new Error(`${v} depends on where it is used, so it isn't one number.`);
}

/** The names in a list of fonts. @param {string} list */
const namesIn = (list) => list.split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""));
/** @param {string} list @returns {keyof typeof KINDS} */
const kindOf = (list) => (/mono|monaco|menlo|consolas|courier/i.test(list) ? "monospace" : /(?<!sans-)serif|times|georgia|palatino|cambria|new york/i.test(list) ? "serif" : "sans-serif");

/** The font a list starts with: the others only stand in for it. @param {string} v */
function toFont(v) {
  const [first, second] = namesIn(v);
  if (second === CHOSEN || second === LOADED || !SYSTEM.test(first)) return first;
  const kind = kindOf(v);
  throw new Error(`${first} comes with a computer, so Figma can't load it for everyone. Ask which font to draw it in, and name it in the settings, such as fonts: { "${kind}": "${KINDS[kind]}" }.`);
}

/**
 * A list that starts with a font that comes with a computer, with the font it is to be drawn in put first: one the page
 * loads itself, which every computer without the others shows; or else the one a person chose for its kind.
 * @param {string} list @param {{ loaded?: string[], chosen?: Fonts }} fonts `loaded`: the page's own, in small letters
 * @returns {string | undefined}
 */
export function fontFirst(list, { loaded = [], chosen = {} }) {
  const names = FONTS.test(list) ? namesIn(list) : [];
  if (!SYSTEM.test(names[0]) || names[1] === CHOSEN || names[1] === LOADED) return;
  const always = names.findIndex((n) => ALWAYS.test(n));
  const own = names.slice(0, always < 0 ? undefined : always).find((n) => loaded.includes(n.toLowerCase()));
  const first = own ?? chosen[kindOf(list)];
  return first && `"${first}", "${own ? LOADED : CHOSEN}", ${list}`;
}

/** What the code writes, without the font put first, and that font if a person chose it. @param {string} text @returns {{ written: string, chosen?: string }} */
export function asWritten(text) {
  const [put, first, why] = new RegExp(`"([^"]+)", "(${CHOSEN}|${LOADED})", `).exec(text) ?? [""];
  return { written: text.replace(put, ""), chosen: why === CHOSEN ? first : undefined };
}

/** A name a package makes up for a font it loads, which Figma doesn't know it by: "Inter Variable", "__Inter_d65c78". */
const MADE_UP = /^(?:__(\w+)_[\da-f]{6}|(.+) Variable)$/;
/** What such a font was most likely called by its maker; nothing for any other. @param {string} font @returns {string | undefined} */
const makers = (font) => {
  const [, hashed, plain] = MADE_UP.exec(font) ?? [];
  return (hashed ?? plain)?.replace(/_/g, " ");
};
/** What to add to the settings for a font by such a name; nothing for any other, or once it is there. @param {string} font @param {Record<string, string>} [chosen] @returns {string | undefined} */
export const askName = (font, chosen = {}) =>
  chosen[font] || !makers(font) ? undefined : `${font} is what the project's package calls a font, and Figma may not know it by that. Say which it is, in the settings: fonts: { "${font}": "${makers(font)}" }.`;

/** What is wrong with the fonts chosen in the settings. @param {unknown} fonts @returns {string[]} */
export function wrongFonts(fonts) {
  if (typeof fonts === "string") return [`"fonts" in the settings is "${fonts}". Say which kind of font it is for, such as { "sans-serif": "${fonts}" }.`];
  return Object.entries(fonts ?? {}).flatMap(([kind, name]) => {
    const such = /** @type {Record<string, string>} */ (KINDS)[kind] ?? makers(kind);
    if (!such) return [`"fonts" in the settings has "${kind}". Its kinds are ${Object.keys(KINDS).map((k) => `"${k}"`).join(", ")}.`];
    return typeof name === "string" && /^[^,"']+$/.test(name) ? [] : [`"fonts" in the settings has ${JSON.stringify(name)} for "${kind}". Give it the name of one font, such as "${such}".`];
  });
}

/** @param {string} v @returns {Rgba | undefined} */
export function toColour(v) {
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(v);
  if (hex) {
    const long = hex[1].length < 6 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    const [r, g, b, a = 255] = (long.match(/../g) ?? []).map((h) => parseInt(h, 16));
    return { r: r / 255, g: g / 255, b: b / 255, a: a / 255 };
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(v);
  if (rgb) {
    const [r, g, b] = rgb.slice(1, 4).map((n) => Number(n) / 255);
    return { r, g, b, a: rgb[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1) };
  }
  // How a browser writes a colour it was given in another space. One outside the screen's own is brought to its edge.
  const srgb = /^color\(srgb ([^/)]+)(?:\/\s*([^)]+))?\)$/.exec(v);
  if (srgb) {
    const within = (/** @type {string} */ n) => Math.min(1, Math.max(0, Number(n) || 0));
    const [r, g, b] = srgb[1].trim().split(/\s+/).map(within);
    return { r, g, b, a: srgb[2] === undefined ? 1 : within(srgb[2].trim()) };
  }
  if (v === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
}
