// Tokens kept as CSS variables, read from a stylesheet: each becomes a Figma variable, a link to another where it names
// another, or a line in `skipped` with its reason. A project whose tokens are kept another way has a reader of its own.
import { translate } from "./translate.mjs";

/** @typedef {import("./kit-format.mjs").Variable} Variable */
/** @typedef {import("./kit-format.mjs").Skipped} Skipped */
/** @typedef {import("./kit-format.mjs").Collection} Collection */

export const COLOUR = ["FRAME_FILL", "SHAPE_FILL", "TEXT_FILL", "STROKE_COLOR"];

/** Where Figma offers a number or words, by what the name says it is for. The first that fits. */
const PLACES = /** @type {[RegExp, string[]][]} */ ([
  [/radius|corner|round/, ["CORNER_RADIUS"]],
  [/weight/, ["FONT_WEIGHT"]],
  [/leading|line/, ["LINE_HEIGHT"]],
  [/font-?size|text|size/, ["FONT_SIZE"]],
  [/font|family/, ["FONT_FAMILY"]],
  [/tracking|letter/, ["LETTER_SPACING"]],
  [/space|gap|pad|gutter/, ["GAP"]],
  [/border|stroke|hairline/, ["STROKE_FLOAT"]],
  [/width|height|size/, ["WIDTH_HEIGHT"]],
]);

/** The rules of a stylesheet, each with its at-rules: enough of CSS for a file of variables. @param {string} css */
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  /** @type {{ at: string[], selector: string, body: string }[]} */
  const found = [];
  /** @param {string} s @param {string[]} at */
  const walk = (s, at) => {
    for (let i = 0; i < s.length; ) {
      const open = s.indexOf("{", i);
      if (open < 0) return;
      let depth = 1;
      let end = open + 1;
      for (; end < s.length && depth; end++) depth += s[end] === "{" ? 1 : s[end] === "}" ? -1 : 0;
      const head = s.slice(i, open).split(";").at(-1)?.trim() ?? "";
      const body = s.slice(open + 1, end - 1);
      if (head.startsWith("@")) walk(body, [...at, head]);
      else found.push({ at, selector: head, body });
      i = end;
    }
  };
  walk(text, []);
  return found;
}

/** The variables a rule sets. @param {string} body */
const declared = (body) => [...body.matchAll(/(--[\w-]+)\s*:\s*((?:"[^"]*"|'[^']*'|[^;"'])+)/g)].map((m) => /** @type {const} */ ([m[1], m[2].trim()]));

/**
 * @param {string} css
 * @param {{ dark: string }} how `dark`: what a dark rule's selector, or its at-rule, holds ('[data-mode="dark"]', '.dark')
 * @returns {{ variables: Variable[], skipped: Skipped[] }}
 */
export function cssTokens(css, how) {
  /** Each name's value at each screen width it starts at. @type {Map<string, Map<number, string>>} */
  const light = new Map();
  /** @type {Map<string, string>} */
  const dark = new Map();
  for (const { at, selector, body } of rules(css)) {
    const isDark = selector.includes(how.dark) || at.some((a) => a.includes(how.dark));
    const width = at.map((a) => /^@media\s*\(\s*(?:min-width:|width\s*>=)\s*(\d+)px\s*\)$/.exec(a)?.[1]);
    if (isDark) for (const [n, v] of declared(body)) dark.set(n, v);
    else if (/(^|,)\s*(:root|html)\s*(,|$)/.test(selector) && width.every(Boolean)) {
      for (const [n, v] of declared(body)) light.set(n, (light.get(n) ?? new Map()).set(Number(width[0] ?? 0), v));
    }
  }
  for (const [n, v] of dark) if (!light.has(n)) light.set(n, new Map([[0, v]]));

  /** @type {Variable[]} */
  const variables = [];
  /** @type {Skipped[]} */
  const skipped = [];
  const names = [...light.keys()];
  const groups = new Set(names.map((n) => n.slice(2).split("-")[0]).filter((g, i, all) => all.indexOf(g) !== i));
  const nameOf = (/** @type {string} */ n) => {
    const [first, ...rest] = n.slice(2).split("-");
    return groups.has(first) && rest.length ? `${first}/${rest.join("-")}` : n.slice(2);
  };
  const linkOf = (/** @type {string} */ v) => /^var\(\s*(--[\w-]+)\s*\)$/.exec(v)?.[1];
  /** What a value comes to, its links followed. @param {string} v @param {boolean} night @param {string[]} seen @returns {ReturnType<typeof translate>} */
  const resolve = (v, night, seen = []) => {
    const to = linkOf(v);
    if (!to) return translate(v, { round: true });
    if (seen.includes(to)) throw new Error(`${[...seen, to].join(" names ")}: a circle.`);
    const next = (night && dark.get(to)) || light.get(to)?.get(0);
    if (next === undefined) throw new Error(`It names ${to}, which isn't set.`);
    try {
      return resolve(next, night, [...seen, to]);
    } catch (e) {
      throw new Error(`It follows ${to}, which can't be a variable: ${/** @type {Error} */ (e).message}`, { cause: e });
    }
  };

  for (const [css, widths] of light) {
    try {
      const steps = [...widths].sort(([a], [b]) => a - b);
      /** @type {Variable[]} */
      const made = [];
      for (const [width, code] of steps) {
        const value = resolve(code, false);
        const name = steps.length > 1 ? `${nameOf(css)}/${width}` : nameOf(css);
        if (Array.isArray(value)) throw new Error(`${code} is several numbers, and a variable holds one.`);
        if (typeof value === "object") {
          made.push(variable("Colour light", name, code, false), variable("Colour dark", name, dark.get(css) ?? code, true));
        } else made.push(variable("Size and type", name, code, false));
      }
      variables.push(...made);
    } catch (e) {
      skipped.push({ from: css, css, reason: /** @type {Error} */ (e).message });
    }

    /** @param {Collection} collection @param {string} name @param {string} code @param {boolean} night @returns {Variable} */
    function variable(collection, name, code, night) {
      const value = /** @type {Exclude<ReturnType<typeof translate>, number[]>} */ (resolve(code, night));
      const to = linkOf(code);
      const type = typeof value === "object" ? "COLOR" : typeof value === "number" ? "FLOAT" : "STRING";
      return {
        key: `${collection}/${name}`,
        collection,
        name,
        type,
        value: to ? { link: `${collection}/${nameOf(to)}` } : value,
        css,
        code,
        from: css,
        about: "",
        scopes: type === "COLOR" ? COLOUR : (PLACES.find(([says]) => says.test(css))?.[1] ?? []),
      };
    }
  }
  return { variables, skipped };
}
