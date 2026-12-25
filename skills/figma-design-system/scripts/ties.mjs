// Which token each value comes from, found by asking the page: change one token, and see which values move. It works
// through inherit, currentColor and sums, and tells two tokens of one value apart, which reading the CSS would not.
import { heldIn } from "./kit-format.mjs";
import { declarations, inPage, READS, readRaw, shape } from "./measure.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("./kit-format.mjs").Variable} Variable */
/** @typedef {import("./measure.mjs").Kind} Kind */
/** @typedef {import("./measure.mjs").Measured} Measured */

/**
 * Runs in the page: changes each name in turn, and gives the places in the layer's reading that moved. With no element
 * it only says which names it could change.
 * @param {Element | null} el @param {{ kind: Kind, names: { name: string, colour: boolean }[] }} what
 * @param {typeof import("./read-layer.mjs").readLayer} read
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
                  : /^[\w\s,"'-]+$/.test(v) || CSS.supports("font-family", v)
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
  const now = () => (el ? flat(read(el, kind, true), "", {}) : {});
  const before = now();
  /** @type {Record<string, string[]>} */
  const moved = {};
  /** @type {Record<string, string[]>} Those that moved otherwise than the name did: a sum, whatever it comes to today. */
  const astray = {};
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
    const by = /^-?[\d.]+[a-z]+$/.test(v) ? parseFloat(to) / parseFloat(v) : NaN;
    for (const at of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (after[at] === before[at]) continue;
      (moved[at] ??= []).push(name);
      if (Math.abs(Number(after[at]) / Number(before[at]) - by) > 0.01) (astray[at] ??= []).push(name);
    }
    if (style === null) root.toggleAttribute("style", false);
    else root.setAttribute("style", style);
  }
  return { moved, astray, changed, unchanged };
}

/** @param {readonly Variable[]} variables */
const cssNames = (variables) => [...new Map(variables.flatMap((v) => (v.css ? [[v.css, { name: v.css, colour: v.type === "COLOR" }]] : []))).values()];
const run = `${READS} return (${probe})(el, what, readLayer)`;

/** Which tokens the page let be changed, and which not: a token nothing can change would be missing without a word. @param {Page} page @param {readonly Variable[]} variables */
export async function probed(page, variables) {
  const { changed, unchanged } = await page.locator(":root").evaluate(inPage(["el", "what"], `${READS} return (${probe})(null, what, readLayer)`), { kind: "frame", names: cssNames(variables) });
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
  /** The names a token's own value is made from, all the way: the one it is linked to, or those its sum has. @param {string} css */
  const madeFrom = (css) => {
    const all = new Set([css]);
    for (const name of all) {
      for (const { css, value, code } of offered) {
        if (css !== name) continue;
        const link = typeof value === "object" && "link" in value ? byKey.get(value.link)?.css : undefined;
        for (const to of [link, ...[...String(code).matchAll(/var\(\s*(--[^\s,)]+)/g)].map(([, n]) => n.replace(/\\/g, ""))]) if (to) all.add(to);
      }
    }
    return [...all].slice(1);
  };

  const raw = await readRaw(page, selector, kind);
  const { moved, astray } = /** @type {ReturnType<typeof probe>} */ (await page.locator(selector).first().evaluate(inPage(["el", "what"], run), { kind, names: cssNames(offered) }));
  const wrote = await declarations(page, selector);

  return shape(raw, (value, css, says, at) => {
    const all = moved[at] ?? [];
    // A token and those it is made from all move it: the part uses the first.
    const names = all.filter((n) => !all.some((other) => other !== n && madeFrom(other).includes(n)));
    const said = [says, css && wrote(css)].filter(Boolean).join(": ");
    if (!names.length) return { value, plain: said };
    // Several variables can share a CSS name, one for each screen width or text size: the one with this value is meant.
    const tie = names.length === 1 && !astray[at]?.includes(names[0]) ? offered.find((v) => v.css === names[0] && alike(valueOf(v), value)) : undefined;
    if (tie) return { value: /** @type {typeof value} */ (valueOf(tie)), tie: tie.key };
    return { value, plain: `worked out from ${names.join(" and ")} (${said})` };
  });
}

/**
 * What a variable gives a layer's opacity, Figma takes as hundredths: 0.5 would leave next to nothing to see. So a token
 * for it is written that way, with all that share its number: those it links to or that link to it, and what it is at
 * other widths. So is one only named for it. Where something else is tied to that number too, it stays as the code has
 * it, and the layer has its own.
 * @param {import("./kit-format.mjs").Kit} kit
 */
export function inHundredths(kit) {
  /** @type {{ field: string, tie: string, fields: import("./kit-format.mjs").Layer["fields"] }[]} */
  const ties = [];
  const read = (/** @type {{ fields: object }} */ on) => {
    const fields = /** @type {import("./kit-format.mjs").Layer["fields"]} */ (on.fields);
    for (const [field, { tie }] of Object.entries(fields)) if (tie) ties.push({ field, tie, fields });
  };
  const walk = (/** @type {import("./kit-format.mjs").Layer} */ l) => {
    read(l);
    heldIn(l).forEach(walk);
  };
  kit.textStyles.forEach(read);
  for (const c of kit.components) for (const v of c.variants) walk(v.tree);

  const seen = ties.filter((t) => t.field === "opacity");
  const named = kit.variables.filter((v) => v.type === "FLOAT" && /opacity/i.test(v.css ?? v.name));
  // One over 1 says the project counts in hundredths itself.
  const wanted = [...kit.variables.filter((v) => seen.some((t) => t.tie === v.key)), ...(named.some((v) => Number(v.value) > 1) ? [] : named)];
  const links = (/** @type {Variable} */ a, /** @type {Variable} */ b) => typeof a.value === "object" && "link" in a.value && a.value.link === b.key;
  /** @type {Map<string, Variable>} */
  const now = new Map();
  for (const v of wanted) {
    if (now.has(v.key)) continue;
    const alike = new Set([v]);
    for (const a of alike) for (const b of kit.variables) if (links(a, b) || links(b, a) || (a.css && a.css === b.css)) alike.add(b);
    const held = ties.filter((t) => [...alike].some((a) => a.key === t.tie));
    if (held.every((t) => t.field === "opacity")) {
      for (const a of alike) now.set(a.key, { ...a, scopes: ["OPACITY"], ...(typeof a.value === "number" ? { value: Math.round(a.value * 1e6) / 1e4 } : {}) });
      continue;
    }
    for (const a of alike) now.set(a.key, { ...a, scopes: a.scopes.filter((s) => s !== "OPACITY") });
    for (const { tie, fields } of held.filter((t) => t.field === "opacity")) {
      const { value } = fields.opacity;
      fields.opacity = { value, plain: `${kit.variables.find((a) => a.key === tie)?.css ?? tie} is ${value}. Figma would take it as hundredths, and something else is tied to that number too` };
    }
  }
  kit.variables = kit.variables.map((v) => now.get(v.key) ?? v);
}

/** Whether two values are the same to the eye: a browser keeps a colour in 256 steps. @param {unknown} a @param {unknown} b @returns {boolean} */
export function alike(a, b) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.01;
  if (typeof a === "object" && typeof b === "object" && a && b) {
    return ["r", "g", "b", "a"].every((k) => Math.abs(/** @type {Record<string, number>} */ (a)[k] - /** @type {Record<string, number>} */ (b)[k]) < 1 / 255);
  }
  return a === b;
}
