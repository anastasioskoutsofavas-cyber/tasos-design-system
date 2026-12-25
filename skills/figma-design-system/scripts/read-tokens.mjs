// Tokens kept as CSS variables, read from the project's own examples: the browser says which rule wins and what each
// comes to, in either theme and at every screen width, so nothing here has to know how the CSS is written. Each becomes
// a Figma variable, a link to another where it names another, or a line in `skipped` with its reason.
import { inPage } from "./measure.mjs";
import { nodeOf, sessionOf, turn } from "./browser.mjs";
import { OFFERED, webs } from "./kit-format.mjs";
import { ROUND, asWritten, toColour, translate } from "./translate.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("./kit-format.mjs").Variable} Variable */
/** @typedef {import("./kit-format.mjs").Skipped} Skipped */
/** @typedef {import("./kit-format.mjs").Rgba} Rgba */
/** What a name holds in one theme at one width: the CSS that sets it, what the page makes of that, and its value or why it has none. */
/** @typedef {{ code: string, text: string, value?: Rgba | number | string, reason?: string }} Read */
/** @typedef {"Light" | "Dark"} Theme */

const ONLY_DARK = "It is set only in the dark theme";

export const COLOUR = ["FRAME_FILL", "SHAPE_FILL", "TEXT_FILL", "STROKE_COLOR"];

/** Where Figma offers a number or words, by what the name says it is for. The first that fits, and takes its kind. */
const PLACES = /** @type {[RegExp, string[]][]} */ ([
  [/opacity/, ["OPACITY"]],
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

/** Runs in the page: the widths, in pixels, where a rule that sets variables starts or stops. @returns {number[]} */
function edges() {
  /** @type {Set<number>} */
  const found = new Set();
  const probe = document.createElement("i");
  document.documentElement.append(probe);
  /** A length in pixels, a sum or in any unit. A rem in a media query is the browser's own 16px, whatever the page's is. */
  const px = (/** @type {string} */ v) => {
    probe.style.cssText = `position:absolute;font-size:16px;width:${v.replace(/rem\b/g, "em")}`;
    return parseFloat(getComputedStyle(probe).width);
  };
  const LENGTH = "((?:[^()<>=]|\\((?:[^()]|\\([^()]*\\))*\\))+)";
  const read = (/** @type {string} */ media) => {
    // From a width on, or above it: "min-width: 48em", "width >= 768px", "768px <= width".
    for (const [, v] of media.matchAll(new RegExp(`min-width:${LENGTH}`, "g"))) found.add(Math.ceil(px(v)));
    for (const [, v] of media.matchAll(new RegExp(`max-width:${LENGTH}`, "g"))) found.add(Math.floor(px(v)) + 1);
    const sides = [...media.matchAll(new RegExp(`width\\s*([<>]=?)${LENGTH}`, "g"))].map(([, is, v]) => ({ is, at: px(v) }));
    for (const [, v, is] of media.matchAll(new RegExp(`${LENGTH}([<>]=?)\\s*width`, "g"))) sides.push({ is: is.replace(/[<>]/, (c) => (c === "<" ? ">" : "<")), at: px(v) });
    for (const { is, at } of sides) found.add(is === ">=" || is === "<" ? Math.ceil(at) : Math.floor(at) + 1);
  };
  const walk = (/** @type {CSSRuleList} */ rules) => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule && /--[\w-]+\s*:/.test(rule.cssText)) read(rule.conditionText);
      if (rule instanceof CSSImportRule) {
        read(rule.media.mediaText);
        open(rule.styleSheet);
      } else if ("cssRules" in rule) walk(/** @type {CSSGroupingRule} */ (rule).cssRules);
    }
  };
  const open = (/** @type {CSSStyleSheet | null} */ sheet) => {
    try {
      if (!sheet) return;
      if (sheet.media.length && [...sheet.cssRules].some((r) => /--[\w-]+\s*:/.test(r.cssText))) read(sheet.media.mediaText);
      walk(sheet.cssRules);
    } catch {
      // A stylesheet from another address keeps its rules to itself.
    }
  };
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) open(sheet);
  probe.remove();
  return [...found].filter((n) => n > 0).sort((a, b) => a - b);
}

/**
 * Runs in the page: what each name comes to there. A colour as red, green and blue; a length in pixels, when it is the
 * same whatever text it stands in; a time in milliseconds; a number; or its words, for `translate` to read.
 * @param {string[]} names
 */
function comesTo(names) {
  const root = document.documentElement;
  const own = getComputedStyle(root);
  const probe = document.createElement("i");
  root.append(probe);
  const its = getComputedStyle(probe);
  /** @param {string} property @param {string} v @param {string} [among] the text round it */
  const as = (property, v, among = "font-size:10px;line-height:20px") => {
    probe.style.cssText = among;
    probe.style.setProperty(property, v, "important");
    return probe.style.getPropertyValue(property) ? its.getPropertyValue(property) : "";
  };
  const depends = (/** @type {string} */ v) => ({ reason: `${v} depends on where it is used, so it isn't one number.` });
  const found = names.map((name) => {
    const text = own.getPropertyValue(name).trim();
    if (!text) return { text };
    // The three numbers inside an hsl(), as many projects keep them.
    const bare = /^-?[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%(\s*\/\s*[\d.]+%?)?$/.test(text);
    const colour = as("color", bare ? `hsl(${text})` : text);
    if (colour) {
      if (/currentcolor/i.test(text)) return { text, reason: `${text} depends on where it is used, so it isn't one colour.` };
      return { text, colour: /^rgba?\(/.test(colour) ? colour : as("color", `color(from ${colour} srgb r g b / alpha)`) };
    }
    const length = as("text-indent", text);
    if (length) {
      const half = /^([\d.]+)%$/.exec(text);
      if (half && Number(half[1]) >= 50 && /radius|corner|round/.test(name)) return { text, round: true };
      const same = length === as("text-indent", text, "font-size:17px;line-height:31px");
      if (!same || !/^-?[\d.e+-]+px$/.test(length) || /\d(?:[sdl]?v(?:[whib]|min|max)|cq(?:[whib]|min|max))\b/i.test(text)) return { text, ...depends(text) };
      return { text, number: parseFloat(length) };
    }
    const time = /^(-?[\d.e+-]+)s$/.exec(as("transition-duration", text));
    if (time) return { text, number: Math.round(Number(time[1]) * 1e6) / 1e3 };
    const plain = as("scale", text);
    return /^-?[\d.e+-]+$/.test(plain) ? { text, number: Number(plain) } : { text };
  });
  probe.remove();
  return found;
}

/** The variables set on the page's root, each with the CSS that wins. A reset on every element isn't a token; declarations straight inside a nested @media have no selector of their own. @param {Page} page @returns {Promise<Map<string, string>>} */
async function declared(page) {
  const { matchedCSSRules = [], inlineStyle } = await sessionOf(page).send("CSS.getMatchedStylesForNode", { nodeId: await nodeOf(page, ":root") });
  const rules = matchedCSSRules.filter(({ rule, matchingSelectors }) => matchingSelectors.some((i) => !rule.selectorList.selectors[i]?.text.startsWith("*"))).map(({ rule }) => rule.style);
  /** @type {Map<string, string>} */
  const code = new Map();
  const loud = new Set();
  // The rules come weakest first.
  for (const style of [...rules, ...(inlineStyle ? [inlineStyle] : [])]) {
    for (const p of style.cssProperties) {
      const name = p.name.replace(/\\/g, "");
      if (!name.startsWith("--") || p.disabled || (loud.has(name) && !p.important)) continue;
      code.set(name, p.value.replace(/\s*!important$/, "").trim());
      if (p.important) loud.add(name);
    }
  }
  return code;
}

/** @param {string} code @returns {string | undefined} */
const linkOf = (code) => /^var\(\s*(--[^\s,)]+)\s*(?:,[\s\S]*)?\)$/.exec(code)?.[1].replace(/\\/g, "");

/** Every name on the page as it is now. @param {Page} page @returns {Promise<Map<string, Read>>} */
async function readNow(page) {
  const code = await declared(page);
  const names = [...code.keys()];
  /** @type {({ text: string, colour?: string, number?: number, round?: boolean, reason?: string })[]} */
  const found = await page.evaluate(inPage(["names"], `return (${comesTo})(names)`), names);
  /** @param {string} name @param {number} i @returns {[string, Read]} */
  const read = (name, i) => {
    const { text, colour, number, round, reason } = found[i];
    const base = { code: /** @type {string} */ (code.get(name)), text };
    if (reason) return [name, { ...base, reason }];
    if (!text) {
      const lost = [...base.code.matchAll(/var\(\s*(--[^\s,)]+)/g)].map((m) => m[1].replace(/\\/g, "")).find((n) => n !== name && !found[names.indexOf(n)]?.text);
      return [name, { ...base, reason: lost ? `It names ${lost}, which isn't set.` : "It is empty." }];
    }
    if (colour) return [name, { ...base, value: toColour(colour) }];
    if (round) return [name, { ...base, value: ROUND }];
    if (number !== undefined) return [name, { ...base, value: number }];
    try {
      const value = translate(text);
      if (webs(value)) return [name, { ...base, reason: `${text} is a length in quotes, for a script to read.` }];
      return [name, Array.isArray(value) ? { ...base, reason: `${text} is several numbers, and a variable holds one.` } : { ...base, value }];
    } catch (e) {
      return [name, { ...base, reason: /** @type {Error} */ (e).message }];
    }
  };
  return new Map(names.map(read));
}

/**
 * The tokens the examples' pages set on their root.
 * @param {Awaited<ReturnType<typeof import("./browser.mjs").openBrowser>>} browser
 * @param {{ url: string, root: string }[]} examples each part's first, since a part may bring tokens of its own
 * @param {import("./browser.mjs").Dark} dark
 * @param {Error[]} [lost] takes what each example that can't be shown says, and the others are read; without it, the first stops it
 * @returns {Promise<{ variables: Variable[], skipped: Skipped[] }>}
 */
export async function readTokens(browser, examples, dark, lost) {
  /** Each name in each theme, by the width it was read from. @type {Map<string, Record<Theme, Map<number, Read>>>} */
  const all = new Map();
  /** @type {Set<number>} */
  const starts = new Set([0]);
  for (const { url, root } of examples) {
    const page = await browser.sized(url, { root, dark }).catch((e) => {
      if (!lost) throw e;
      lost.push(e);
    });
    if (!page) continue;
    const names = new Set((await declared(page)).keys());
    await turn(page, dark, true);
    for (const n of (await declared(page)).keys()) names.add(n);
    if ([...names].every((n) => all.has(n))) continue;
    const at = /** @type {number[]} */ (await page.evaluate(edges));
    const known = new Set(all.keys());
    for (const width of [0, ...at]) {
      starts.add(width);
      await page.setViewportSize({ width: width || Math.max(1, (at[0] ?? 1025) - 1), height: 700 });
      for (const theme of /** @type {const} */ (["Light", "Dark"])) {
        await turn(page, dark, theme === "Dark");
        for (const [name, read] of await readNow(page)) {
          if (known.has(name)) continue;
          if (!all.has(name)) all.set(name, { Light: new Map(), Dark: new Map() });
          all.get(name)?.[theme].set(width, read);
        }
      }
    }
  }
  if (!all.size && !lost?.length) throw new Error("The examples set no CSS variables on the page's root (:root), so there are no tokens to draw. If they are kept another way, give the settings a tokens function.");
  return asVariables(all, [...starts].sort((a, b) => a - b));
}

/**
 * @param {Map<string, Record<Theme, Map<number, Read>>>} all @param {number[]} widths
 * @returns {{ variables: Variable[], skipped: Skipped[] }}
 */
function asVariables(all, widths) {
  const nameFor = namer([...all.keys()]);
  const readAt = (/** @type {string} */ name, /** @type {Theme} */ theme, /** @type {number} */ width) => {
    const by = all.get(name)?.[theme];
    const from = [...(by?.keys() ?? [])].filter((w) => w <= width).sort((a, b) => b - a)[0];
    return from === undefined ? undefined : by?.get(from);
  };
  /** @typedef {{ code: string, value: Rgba | number | string, to?: string }} Side */
  /** @typedef {{ width: number, Light: Side, Dark: Side }} Step */
  /** @type {Map<string, { steps: Step[] } | { reason: string }>} */
  const made = new Map();
  /** Where the value a name has at a width starts. @param {string} name @param {number} width */
  const startOf = (name, width) => {
    const to = made.get(name);
    return to && "steps" in to ? (to.steps.filter((s) => s.width <= width).at(-1)?.width ?? 0) : 0;
  };
  const keyOf = (/** @type {string} */ collection, /** @type {string} */ name, /** @type {number} */ width) => `${collection}/${name.slice(2)}${width ? `@${width}` : ""}`;

  /** @param {string} name @returns {{ steps: Step[] } | { reason: string }} */
  const make = (name) => {
    const known = made.get(name);
    if (known) return known;
    const done = work(name);
    made.set(name, done);
    return done;
  };
  /** @param {string} name @returns {{ steps: Step[] } | { reason: string }} */
  const work = (name) => {
    /** @type {Step[]} */
    const steps = [];
    let last = "";
    for (const width of widths) {
      /** @param {Theme} theme @returns {Side | { reason: string }} */
      const side = (theme) => {
        const read = readAt(name, theme, width);
        const other = readAt(name, theme === "Light" ? "Dark" : "Light", width);
        if (!read?.text && other?.text) return { reason: theme === "Light" ? `${ONLY_DARK}, so the light one would have nothing.` : "It isn't set in the dark theme." };
        if (!read) return { reason: `It isn't set on a screen ${width || widths[1] - 1}px wide.` };
        const to = linkOf(read.code);
        // A link only when the page says so too: both come to the same.
        if (to && read.text && readAt(to, theme, width)?.text === read.text) {
          const target = make(to);
          if ("steps" in target) {
            const at = target.steps.filter((s) => s.width <= width).at(-1);
            if (at) return { code: read.code, value: at[theme].value, to };
          } else if (read.reason) return { reason: `It follows ${to}, which can't be a variable: ${target.reason}` };
        }
        return read.value === undefined ? { reason: read.reason ?? "It has no value." } : { code: read.code, value: read.value };
      };
      const [light, night] = [side("Light"), side("Dark")];
      if ("reason" in light) return light;
      if ("reason" in night) return night;
      const colour = typeof light.value === "object";
      if (typeof light.value !== typeof night.value || (!colour && light.value !== night.value)) {
        return { reason: `It is ${readAt(name, "Light", width)?.text} in the light theme and ${readAt(name, "Dark", width)?.text} in the dark one, and a size has one value for both.` };
      }
      if (steps.length && typeof steps[0].Light.value !== typeof light.value) return { reason: "It is one kind of value on some screens and another on others." };
      // A size has one variable for both themes, so the light one speaks for it.
      const now = JSON.stringify([light, ...(colour ? [night] : [])].map(({ value, to }) => (to ? [to, startOf(to, width)] : value)));
      if (now !== last) steps.push({ width, Light: light, Dark: night });
      last = now;
    }
    return { steps };
  };

  /** @type {Variable[]} */
  const variables = [];
  /** @type {Skipped[]} */
  const skipped = [];
  for (const css of all.keys()) {
    const token = make(css);
    if ("reason" in token) {
      skipped.push({ from: css, css, reason: token.reason });
      continue;
    }
    for (const step of token.steps) {
      const colour = typeof step.Light.value === "object";
      for (const [collection, { code, value, to }] of /** @type {[Variable["collection"], Side][]} */ (colour ? [["Colour light", step.Light], ["Colour dark", step.Dark]] : [["Size and type", step.Light]])) {
        const type = colour ? "COLOR" : typeof value === "number" ? "FLOAT" : "STRING";
        const { written, chosen } = asWritten(code);
        variables.push({
          key: keyOf(collection, css, step.width),
          collection,
          name: nameFor(css, token.steps.length > 1 ? step.width : undefined),
          type,
          value: to ? { link: keyOf(collection, to, startOf(to, step.width)) } : value,
          css,
          code: written,
          from: css,
          about: chosen ? `Drawn in ${chosen}, chosen for this file: the code's own font comes with a computer.` : "",
          scopes: type === "COLOR" ? COLOUR : (PLACES.find(([says, [place]]) => says.test(css) && OFFERED[type].includes(place))?.[1] ?? []),
        });
      }
    }
  }
  return { variables, skipped };
}

/**
 * What a person reads in Figma: names that share a first word are a group, and a value for some widths names its own.
 * Only the key says which token it is, so a name may change with its neighbours.
 * @param {string[]} all
 */
function namer(all) {
  const first = (/** @type {string} */ n) => n.slice(2).split("-")[0];
  const groups = new Set(all.map(first).filter((g, i, every) => every.indexOf(g) !== i));
  /** @type {Map<string, string>} */
  const taken = new Map();
  return (/** @type {string} */ css, /** @type {number | undefined} */ width) => {
    const own = css.slice(2).replace(/[.{}/]/g, "_");
    const rest = own.split("-").slice(1).join("-");
    const at = width === undefined ? "" : `/${width}`;
    const token = `${css}${at}`;
    let name = `${groups.has(first(css)) && rest ? `${first(css)}/${rest}` : own}${at}`;
    // --gap at 0px wide and --gap-0 would both be gap/0.
    while (taken.has(name) && taken.get(name) !== token) name = `${name}-`;
    taken.set(name, token);
    return name;
  };
}

/** What each token is in the end, through any links to others, by its key. @param {readonly Variable[]} variables */
export function endsOf(variables) {
  const byKey = new Map(variables.map((v) => [v.key, v.value]));
  /** @param {Variable["value"] | undefined} v @returns {unknown} */
  const real = (v) => (typeof v === "object" && "link" in v ? real(byKey.get(v.link)) : v);
  return (/** @type {string} */ key) => JSON.stringify(real(byKey.get(key)));
}

/**
 * What is wrong when the dark theme changes no colour: its switch in the settings doesn't work here, and a kit made all
 * the same would call the light colours dark.
 * @param {readonly Variable[]} variables @param {import("./browser.mjs").Dark} dark @param {readonly Skipped[]} [skipped] @returns {string | undefined}
 */
export function sameInBoth(variables, dark, skipped = []) {
  const end = endsOf(variables);
  if (variables.some((v) => v.collection === "Colour dark" && end(v.key) !== end(v.key.replace("Colour dark", "Colour light")))) return;
  const half = skipped.filter((s) => s.reason.startsWith(ONLY_DARK)).map((s) => s.css);
  if (half.length && dark !== "computer" && !("off" in dark)) {
    const [attribute, on] = "class" in dark ? ["class", dark.class] : [dark.attribute, dark.on];
    return `${half.slice(0, 3).join(", ")}${half.length > 3 ? ` and ${half.length - 3} more are` : half.length > 1 ? " are" : " is"} set only in the dark theme. If the light one has a value of its own on the page's root, add it to "dark" in the settings: { attribute: "${attribute}", on: "${on}", off: "light" }.`;
  }
  const how = dark === "computer" ? "when the computer is set to dark" : `when the dark theme is turned on with ${"class" in dark ? `class="${dark.class}"` : `${dark.attribute}="${dark.on}"`} on the page's root`;
  return `No colour changes ${how}. Check "dark" in the settings: an attribute or a class on the page's root, or "computer" when only the computer's own setting turns it on. A design system with no dark theme can't be drawn yet.`;
}
