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
/** Fonts that come with a computer or name a kind of font: a file for everyone can't use them. */
const SYSTEM = /^(ui-[\w-]+|system-ui|-apple-system|blinkmacsystemfont|sf (mono|pro.*)|menlo|monaco|consolas|courier( new)?|segoe ui.*|helvetica.*|arial|georgia|times.*|monospace|sans-serif|serif|cursive)$/i;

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
  if (/^[\w\s,"'-]+$/.test(v)) return toFont(v);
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

/** The first font in a list that anyone can load. @param {string} v */
function toFont(v) {
  const fonts = v.split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""));
  const own = fonts.find((f) => f && !SYSTEM.test(f));
  if (!own) throw new Error(`${v} names only fonts that come with a computer, which a file for everyone can't use.`);
  return own;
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
