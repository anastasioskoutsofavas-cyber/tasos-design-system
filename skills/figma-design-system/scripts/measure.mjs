// What a layer looks like where it is drawn, in Figma's field names: each value plain, with the CSS that wrote it. The
// tokens behind them are ties.mjs's to find.
import { nodeOf, sessionOf } from "./browser.mjs";
import { readLayer } from "./read-layer.mjs";
import { withLines } from "./rings.mjs";
import { asWritten, translate } from "./translate.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("./kit-format.mjs").Rgba} Rgba */
/** @template T @typedef {import("./kit-format.mjs").Value<T>} Value */
/** @typedef {import("./read-layer.mjs").Raw} Raw */
/** What an element is read as. `lines`: a box that holds nothing but its own words. @typedef {"frame" | "lines" | "text" | "shape"} Kind */
/**
 * @typedef {{
 *   fields: Record<string, Value<number | string>>, fills: Value<Rgba>[], strokes: Value<Rgba>[], notes: string[],
 *   path?: string, painted?: boolean, over?: number, wears?: string[], its?: Record<string, Value<number | string>>, ring?: import("./rings.mjs").Ring, rings?: import("./rings.mjs").Ring[],
 * }} Measured `ring`: its outline; `rings`: the lines round it or inside it that the code draws as shadows, the lowest first
 */

/** A function sent to the page as words, since it carries another inside it. @param {string[]} names @param {string} body @returns {any} */
export const inPage = (names, body) => new Function(...names, body);

/** An element as the page reads it. @param {Page} page @param {string} selector @param {Kind} kind @returns {Promise<Raw>} */
export async function readRaw(page, selector, kind) {
  return page.locator(selector).first().evaluate(inPage(["el", "kind"], `return (${readLayer})(el, kind)`), kind);
}

/** @param {Page} page @param {string} selector @param {Kind} kind @returns {Promise<Measured>} */
export async function measure(page, selector, kind) {
  const raw = await readRaw(page, selector, kind);
  const wrote = await declarations(page, selector);
  return shape(raw, (v, css, says) => ({ value: v, plain: [says, css && wrote(css)].filter(Boolean).join(": ") }));
}

/**
 * A raw reading as measured values, each made by `make` from its value, its CSS property and what is to be said of it.
 * @param {Raw} raw
 * @param {<T>(value: T, css: string, says: string | undefined, path: string) => Value<T>} make
 * @returns {Measured}
 */
export function shape(raw, make) {
  /** @param {Record<string, import("./read-layer.mjs").RawValue>} fields @param {string} at */
  const values = (fields, at) =>
    Object.fromEntries(
      Object.entries(fields).map(([f, { n, css, says }]) => {
        if (f !== "fontFamily") return [f, make(n, css, says, `${at}${f}`)];
        const list = String(n);
        return [f, make(/** @type {string} */ (translate(list)), css, asWritten(list).chosen ? "chosen for Figma, in place of" : says, `${at}${f}`)];
      }),
    );
  /** @param {import("./read-layer.mjs").RawColour} colour @param {string} at */
  const paint = ({ c, css, says }, at) => make(/** @type {Rgba} */ (translate(c)), css, says, at);
  /** @param {import("./read-layer.mjs").RawColour[]} colours @param {string} at */
  const paints = (colours, at) => colours.map((c, i) => paint(c, `${at}${i}`));
  // Which of them can be seen is asked once each is tied: to find a tie, a token's colour is made another.
  const flats = Object.entries(raw.flats ?? {}).map(([i, { spread, colour, ...how }]) => ({ ...how, ...values({ spread }, `flats.${i}.`), colour: paint(colour, `flats.${i}.colour`) }));
  return withLines({
    fields: values(raw.fields, "fields."),
    fills: paints(raw.fills, "fills."),
    strokes: paints(raw.strokes, "strokes."),
    ...(raw.painted ? { painted: true } : {}),
    notes: raw.notes,
    ...(raw.over ? { over: raw.over } : {}),
    ...(raw.wears ? { wears: raw.wears } : {}),
    ...(raw.its ? { its: values(raw.its, "its.") } : {}),
    ...(raw.path ? { path: raw.path } : {}),
    ...(raw.ring ? { ring: { fields: values(raw.ring.fields, "ring.fields."), strokes: paints(raw.ring.strokes, "ring.strokes."), ...(raw.ring.half ? { half: raw.ring.half } : {}) } } : {}),
  }, /** @type {import("./rings.mjs").Flat[]} */ (flats));
}

/** The shorthands that set a property, as well as itself. @param {string} css */
const writers = (css) => {
  const own = [css];
  const parts = css.split("-");
  for (let i = parts.length - 1; i > 0; i--) own.push(parts.slice(0, i).join("-"));
  if (/^border-.*-(width|style|color)$/.test(css)) own.push(`border-${parts.at(-1)}`);
  if (/-radius$/.test(css)) own.push("border-radius");
  if (css === "column-gap" || css === "row-gap") own.push("gap");
  if (css === "line-height") own.push("font");
  // The same by where a line starts and ends, instead of left and right.
  const [, what = "inset", side, of = ""] = /^(?:(margin|padding|border)-)?(left|right|top|bottom)(-width|-style|-color)?$/.exec(css) ?? [];
  if (side) {
    const way = `${what}-${/left|right/.test(side) ? "inline" : "block"}`;
    const end = `${way}-${/left|top/.test(side) ? "start" : "end"}`;
    own.push(end + of, end, way + of, way, what);
  }
  if (/^(min-|max-)?(width|height)$/.test(css)) own.push(css.replace("width", "inline-size").replace("height", "block-size"));
  return own;
};

/** What an element takes from the one it is in, where nothing says it for the element itself. */
const PASSED_ON = /^(color$|fill|stroke|font|line-height|letter-spacing|text-(align|transform|underline-offset))/;

/**
 * The declaration that gave an element each property, as the stylesheet writes it: "padding: 3px var(--space-3)".
 * @param {Page} page @param {string} selector
 * @returns {Promise<(css: string) => string>}
 */
export async function declarations(page, selector) {
  const nodeId = await nodeOf(page, selector);
  const { inlineStyle, attributesStyle, matchedCSSRules = [], inherited = [] } = await sessionOf(page).send("CSS.getMatchedStylesForNode", { nodeId });
  /** The rules for one element, and last what is set on it. A font put there for the drawing is no one's writing. @param {typeof matchedCSSRules} rules @param {typeof inlineStyle} set */
  const written = (rules, set) => [...rules.map(({ rule: { origin, style } }) => ({ origin, style })), ...(set ? [{ origin: "regular", style: { cssProperties: set.cssProperties.filter((p) => asWritten(p.value).written === p.value) } }] : [])];
  // What the markup itself says (width="10") is weaker than any rule.
  const markup = (attributesStyle?.cssProperties ?? []).map((p) => ({ ...p, text: p.text ?? p.value }));
  const own = [{ origin: "regular", style: { cssProperties: markup } }, ...written(matchedCSSRules, inlineStyle)];
  const from = [own, ...inherited.map((i) => written(i.matchedCSSRules, i.inlineStyle))];
  return (css) => {
    const names = writers(css);
    for (const rules of PASSED_ON.test(css) ? from : [own]) {
      // The rules come weakest first.
      for (const { origin, style } of [...rules].reverse()) {
        const found = origin === "regular" && [...style.cssProperties].reverse().find((p) => names.includes(p.name) && p.text && !p.disabled);
        if (found) return `${found.name}: ${asWritten(found.value).written}`;
      }
      // One of the browser's own keeps what the page round it says away: a button doesn't take the page's font.
      if (rules.some(({ origin, style }) => origin === "user-agent" && style.cssProperties.some((p) => names.includes(p.name)))) break;
    }
    return "the browser's own";
  };
}
