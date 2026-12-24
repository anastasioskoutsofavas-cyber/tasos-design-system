// Which token each value comes from, found by asking the page: change one token, and see which values move. It works
// through inherit, currentColor and sums, and tells two tokens of one value apart, which reading the CSS would not.
import { declarations, inPage, readRaw, shape } from "./measure.mjs";
import { readLayer } from "./read-layer.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("./kit-format.mjs").Variable} Variable */
/** @typedef {import("./measure.mjs").Kind} Kind */
/** @typedef {import("./measure.mjs").Measured} Measured */

/**
 * Runs in the page: changes each name in turn, and gives the places in the layer's reading that moved. With no element
 * it only says which names it could change.
 * @param {Element | null} el @param {{ kind: Kind, names: { name: string, colour: boolean }[] }} what
 * @param {typeof readLayer} read
 */
function probe(el, { kind, names }, read) {
  const root = document.documentElement;
  const style = root.getAttribute("style");
  /** Another value of the same kind. A sum, or a value in a unit of its own, gets a little more added. */
  const other = (/** @type {string} */ v, /** @type {boolean} */ colour) =>
    colour
      ? /^-?[\d.]+(deg)?\s+[\d.]+%/.test(v) ? "1 2% 3%" : "rgb(1, 2, 3)"
      : /^-?[\d.]+%$/.test(v)
        ? `${parseFloat(v) / 2 + 1}%`
        : /^-?[\d.]+[a-z]+$/.test(v)
          ? v.replace(/^-?[\d.]+/, (n) => String(Number(n) + 3))
          : /^-?[\d.]+$/.test(v)
            ? String(Number(v) + 100)
            : /^cubic-bezier\(/.test(v)
              ? "linear"
              : /^[\d.]+( [\d.]+)+$/.test(v)
                ? "9 9"
                : /^("[^"]*"|'[^']*')$/.test(v)
                  ? '"?"'
                  : /^[\w\s,"'-]+$/.test(v)
                    ? "fantasy"
                    : CSS.supports("text-indent", v)
                      ? `calc(${v} + 3px)`
                      : CSS.supports("transition-duration", v)
                        ? `calc(${v} + 3ms)`
                        : CSS.supports("scale", v)
                          ? `calc(${v} + 100)`
                          : undefined;
  /** @param {unknown} o @param {string} at @param {Record<string, string>} out */
  const flat = (o, at, out) => {
    if (typeof o === "object" && o !== null) {
      if ("n" in o || "c" in o) out[at] = String("n" in o ? o.n : o.c);
      else for (const [k, v] of Object.entries(o)) flat(v, at ? `${at}.${k}` : k, out);
    }
    return out;
  };
  const now = () => (el ? flat(read(el, kind), "", {}) : {});
  const before = now();
  /** @type {Record<string, string[]>} */
  const moved = {};
  /** @type {string[]} */
  const changed = [];
  /** @type {string[]} */
  const unchanged = [];
  for (const { name, colour } of names) {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    const to = other(v, colour);
    if (!v || to === undefined) {
      unchanged.push(name);
      continue;
    }
    root.style.setProperty(name, to, "important");
    if (getComputedStyle(root).getPropertyValue(name).trim() === v) unchanged.push(name);
    else changed.push(name);
    const after = now();
    for (const at of new Set([...Object.keys(before), ...Object.keys(after)])) if (after[at] !== before[at]) (moved[at] ??= []).push(name);
    if (style === null) root.removeAttribute("style");
    else root.setAttribute("style", style);
  }
  return { moved, changed, unchanged };
}

/** @param {readonly Variable[]} variables */
const cssNames = (variables) => [...new Map(variables.flatMap((v) => (v.css ? [[v.css, { name: v.css, colour: v.type === "COLOR" }]] : []))).values()];
const run = `return (${probe})(el, what, ${readLayer})`;

/** Which tokens the page let be changed, and which not: a token nothing can change would be missing without a word. @param {Page} page @param {readonly Variable[]} variables */
export async function probed(page, variables) {
  const { changed, unchanged } = await page.locator(":root").evaluate(inPage(["el", "what"], `el = null; ${run}`), { kind: "frame", names: cssNames(variables) });
  return /** @type {{ changed: string[], unchanged: string[] }} */ ({ changed, unchanged });
}

/**
 * A layer measured, each value tied to the variable it comes from, or plain with the reason.
 * @param {Page} page @param {string} selector @param {Kind} kind @param {readonly Variable[]} variables @param {"Light" | "Dark"} theme
 * @returns {Promise<Measured>}
 */
export async function tiesOf(page, selector, kind, variables, theme) {
  const offered = variables.filter((v) => v.collection === "Size and type" || v.collection === `Colour ${theme.toLowerCase()}`);
  const byKey = new Map(offered.map((v) => [v.key, v]));
  /** @param {Variable | undefined} v @returns {Exclude<Variable["value"], { link: string }> | undefined} */
  const valueOf = (v) => (typeof v?.value === "object" && "link" in v.value ? valueOf(byKey.get(v.value.link)) : v?.value);
  /** The CSS names a name is linked to, all the way. @param {string} css @returns {string[]} */
  const linkedTo = (css) =>
    offered
      .filter((v) => v.css === css)
      .flatMap((v) => (typeof v.value === "object" && "link" in v.value ? (byKey.get(v.value.link)?.css ?? []) : []))
      .flatMap((to) => [to, ...linkedTo(to)]);

  const raw = await readRaw(page, selector, kind);
  const { moved } = /** @type {ReturnType<typeof probe>} */ (await page.locator(selector).first().evaluate(inPage(["el", "what"], run), { kind, names: cssNames(offered) }));
  const wrote = await declarations(page, selector);

  return shape(raw, (value, css, says, at) => {
    const all = moved[at] ?? [];
    // A token and the one it names both move it: the part uses the first.
    const names = all.filter((n) => !all.some((other) => other !== n && linkedTo(other).includes(n)));
    const said = [says, css && wrote(css)].filter(Boolean).join(": ");
    if (!names.length) return { value, plain: said };
    // Several variables can share a CSS name, one for each screen width or text size: the one with this value is meant.
    const tie = names.length === 1 ? offered.find((v) => v.css === names[0] && alike(valueOf(v), value)) : undefined;
    if (tie) return { value: /** @type {typeof value} */ (valueOf(tie)), tie: tie.key };
    return { value, plain: `worked out from ${names.join(" and ")} (${said})` };
  });
}

/** Whether two values are the same to the eye: a browser keeps a colour in 256 steps. @param {unknown} a @param {unknown} b @returns {boolean} */
export function alike(a, b) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.01;
  if (typeof a === "object" && typeof b === "object" && a && b) {
    return ["r", "g", "b", "a"].every((k) => Math.abs(/** @type {Record<string, number>} */ (a)[k] - /** @type {Record<string, number>} */ (b)[k]) < 1 / 255);
  }
  return a === b;
}
