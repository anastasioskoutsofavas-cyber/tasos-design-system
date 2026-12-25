// A part map says what a browser can't show: which looks a part has, which words and slots it takes, and which layers
// are copies of which other part. The skill proposes it and a person confirms it. It never holds a size or a colour:
// those are measured, so a part in Figma can't be a drawing by hand.
import { MARKED, otherFont, otherWeight } from "./browser.mjs";
import { circles, heldIn, lookName, wrongKey, wrongSlots, coloursOf } from "./kit-format.mjs";
import { measure } from "./measure.mjs";
import { inOrder, placeOf, sizesOf } from "./places.mjs";
import { alike, tiesOf } from "./ties.mjs";
import { leftOut, putWords, wordsOf } from "./words.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {import("./kit-format.mjs").Look} Look */
/** @typedef {import("./kit-format.mjs").Layer} Layer */
/** @typedef {import("./kit-format.mjs").Prop} Prop */
/** @typedef {import("./kit-format.mjs").Variable} Variable */
/** @typedef {import("./kit-format.mjs").TextStyle} TextStyle */
/** @typedef {import("./kit-format.mjs").TextField} TextField */
/**
 * A layer of a part. `at` finds its element inside the part's own ("" or nothing is the part itself, or for a copy the
 * element its own part is found by); a text layer is that element's own words. `place` puts right what is measured. `style` names its text style, one
 * for each size when the part has sizes. `look` picks a copy's look from the part's. `wide` is a part
 * that fills its place, `fill` a layer that fills what is left of its row, where measuring doesn't find it. `slots` is what a copy holds in its part's
 * slots. `bare` is a box that is another layer's: only what it holds is measured. A slot with no `at` has no element of
 * its own; what it holds stands in the row the slot is in, so it has that row's direction, alignment and gap.
 * @typedef {{
 *   name: string, kind: Layer["kind"], at?: string, place?: Layer["place"], prop?: string, style?: string | ((look: Look) => string), of?: string,
 *   look?: (look: Look) => Look, set?: Record<string, string>, slots?: Record<string, MapLayer[]>,
 *   wide?: boolean, fill?: boolean, bare?: boolean, layers?: MapLayer[],
 * }} MapLayer
 */
/**
 * @typedef {{
 *   key: string, name: string, level: import("./kit-format.mjs").Component["level"], about: string,
 *   looks: Record<string, string[]>, story: string | ((look: Look) => string), root: string | ((look: Look) => string),
 *   states?: Record<string, string[]>, props: Prop[], tree: MapLayer,
 * }} PartMap
 */

/** What a part's map says; one with no states of its own can leave them out. */
const PART = ["key", "name", "level", "about", "looks", "story", "root", "props", "tree", "states"];
const LAYER = ["name", "kind", "at", "place", "prop", "style", "of", "look", "set", "slots", "wide", "fill", "bare", "layers"];
const LEVELS = ["Atoms", "Molecules", "Organisms"];
const KINDS = ["frame", "text", "shape", "copy", "slot"];
/** What Chromium can be told to show an element in. It says nothing of any other, and shows the element as it is. */
const STATES = "hover active focus focus-visible focus-within target enabled disabled checked indeterminate valid invalid user-valid user-invalid required optional read-only read-write in-range out-of-range placeholder-shown autofill open".split(" ");
/** Names in a sentence: "a", "b" or "c". @param {string[]} names @param {"and" | "or"} last */
export const inWords = (names, last) => names.map((n) => `"${n}"`).join(", ").replace(/, (?="[^"]*"$)/, ` ${last} `);
const whose = (/** @type {string} */ name) => `${name}'${name.endsWith("s") ? "" : "s"}`;
/** A size or a colour, however it is written. */
const DRAWN = (/** @type {unknown} */ v) => typeof v === "number" || (typeof v === "string" && /^#[\da-f]{3,8}$|^(rgb|hsl)a?\(|^-?[\d.]+(px|r?em|%|ch|lh)?$/i.test(v.trim()));

/** What isn't in the shape a map is read in. @param {PartMap} m @returns {string[]} */
function misshapen(m) {
  /** @type {string[]} */
  const problems = [];
  for (const [k, v] of Object.entries(m.looks)) if (!Array.isArray(v)) problems.push(`${whose(m.name)} look ${k} has to be a list, such as ["${v}"].`);
  if (!Array.isArray(m.props)) problems.push(`${whose(m.name)} "props" has to be a list, such as [{ name: "Label", kind: "TEXT", default: "Save" }].`);
  const walk = (/** @type {MapLayer} */ l, /** @type {string} */ holder) => {
    if (!l.name) problems.push(`${m.name}: a layer in ${holder} has no name.`);
    for (const [k, v] of Object.entries({ layers: l.layers, ...l.slots })) {
      if (Array.isArray(v)) v.forEach((c) => walk(c, l.name));
      else if (v !== undefined) problems.push(`${m.name}: ${whose(l.name ?? "a layer")} "${k}" has to be a list of layers.`);
    }
  };
  walk(m.tree, m.name);
  return problems;
}

/** What is wrong with the part maps: none when they can be used. @param {readonly PartMap[]} maps @returns {string[]} */
export function checkMaps(maps) {
  /** @type {string[]} */
  const problems = [];
  /** What a map works out by the look has to work for each. @param {PartMap} m @param {string} what @param {unknown} v */
  const works = (m, what, v) => {
    if (typeof v !== "function") return;
    for (const look of looksOf(m)) {
      try {
        v(look);
      } catch (e) {
        return void problems.push(`${what} can't be worked out for ${lookName(look)}: ${/** @type {Error} */ (e).message}`);
      }
    }
  };
  const whole = maps.filter((m) => {
    const missing = PART.filter((n) => n !== "key" && n !== "states" && /** @type {Record<string, unknown>} */ (m)[n] === undefined);
    const wrong = missing.length ? [`${whose(m.name ?? m.key ?? "A part")} map has no ${inWords(missing, "or")}.`] : misshapen(m);
    problems.push(...wrong);
    return !wrong.length;
  });
  for (const key of new Set(whole.map((m) => m.key))) {
    const same = whole.filter((m) => key && m.key === key);
    if (same.length > 1) problems.push(`${same.map((m) => m.name).join(" and ")} have one key, "${key}". Give each its own: Figma's part is found by it.`);
  }
  for (const m of whole) {
    problems.push(...wrongKey(m));
    for (const k of Object.keys(m)) if (!PART.includes(k)) problems.push(`${whose(m.name)} map has "${k}", which isn't part of one: it can have ${inWords(PART, "and")}.`);
    if (!LEVELS.includes(m.level)) problems.push(`${whose(m.name)} level is "${m.level}". It can be ${inWords(LEVELS, "or")}.`);
    for (const s of Object.keys(m.states ?? {})) if (!Object.values(m.looks).flat().includes(s)) problems.push(`${m.name} has the state "${s}", and no look called that for it to show in.`);
    for (const [look, states] of Object.entries(m.states ?? {})) {
      for (const s of [states].flat()) if (!STATES.includes(s)) problems.push(`${m.name}'s ${look} has the state "${s}", which a browser can't be told to show. ${STATES.includes(s.replace(/^:+/, "")) ? `Write "${s.replace(/^:+/, "")}".` : `It can be ${inWords(STATES, "or")}.`}`);
    }
    for (const v of Object.entries(m.looks).flat(2)) if (/[,=]/.test(v)) problems.push(`${whose(m.name)} look "${v}" has a comma or an equals sign in it. Figma parts the looks in a variant's name with those: write it without.`);
    works(m, `${whose(m.name)} story`, m.story);
    works(m, `${whose(m.name)} root`, m.root);
    if (!m.looks.Theme || String(m.looks.Theme) !== "Light,Dark") problems.push(`${m.name} needs Theme: Light and Dark. Without modes, each part has a light and a dark look.`);
    /** The properties a layer names. @type {Set<string>} */
    const reached = new Set();
    for (const [n, p] of m.props.entries()) {
      if (!["TEXT", "SLOT"].includes(p.kind)) problems.push(`${m.name}'s ${p.name} is of kind "${p.kind}". A property is "TEXT" or "SLOT".`);
      else if (p.kind === "TEXT" && !p.default) problems.push(`${m.name}'s ${p.name} needs words to start with (default).`);
      if (m.props.findIndex((q) => q.name === p.name) < n) problems.push(`${m.name} has two properties called "${p.name}". Give each its own name.`);
      if (p.name in m.looks) problems.push(`${m.name} has a property and a look called "${p.name}". Give each its own name.`);
    }
    const walk = (/** @type {MapLayer} */ l) => {
      const prop = m.props.find((p) => p.name === l.prop);
      if (l.prop) reached.add(l.prop);
      if (!KINDS.includes(l.kind)) problems.push(`${m.name}: ${l.name} ${l.kind ? `is of kind "${l.kind}"` : "has no kind"}. A layer is ${inWords(KINDS, "or")}.`);
      if (prop && ((l.kind === "slot" && prop.kind === "TEXT") || (l.kind === "text" && prop.kind === "SLOT"))) problems.push(`${m.name}: ${l.name} is ${l.kind === "slot" ? "a slot" : "words"}, and its property ${prop.name} is ${prop.kind === "TEXT" ? "words" : "a slot"}.`);
      if (l.look && typeof l.look !== "function") problems.push(`${m.name}: ${whose(l.name)} look has to be worked out from the part's: ({ Theme }) => ({ Theme, … }).`);
      for (const [k, v] of Object.entries(l)) {
        if (k !== "set" && k !== "at" && DRAWN(v)) problems.push(`${m.name}: ${l.name} has ${k}. A map says what a part is made of; how it looks is measured.`);
        else if (!LAYER.includes(k)) problems.push(`${m.name}: ${l.name} has "${k}", which isn't part of a layer: it can have ${inWords(LAYER, "and")}.`);
      }
      works(m, `${m.name}: ${whose(l.name)} style`, l.style);
      works(m, `${m.name}: ${whose(l.name)} look`, l.look);
      if (l.kind === "copy" && !maps.some((p) => p.key === l.of)) problems.push(`${m.name}: ${l.name} is a copy of ${l.of}, which has no map.`);
      if (l.place && !["row", "centred"].includes(l.place)) problems.push(`${m.name}: ${l.name} has the place "${l.place}". A map can only say "row" or "centred"; any other place is measured.`);
      if (l.kind === "text" && !l.style) problems.push(`${m.name}: ${l.name} is text and names no text style. Give it one, such as "Body".`);
      heldIn(l).forEach(walk);
    };
    if (["text", "copy", "slot"].includes(m.tree.kind)) problems.push(`${m.name} is only ${{ text: "words", copy: "a copy", slot: "a slot" }[/** @type {"text"} */ (m.tree.kind)]} (kind "${m.tree.kind}"). Make it a "frame" with that as its layer.`);
    walk(m.tree);
    problems.push(...wrongSlots(m.name, m.tree));
    for (const p of m.props) if (["TEXT", "SLOT"].includes(p.kind) && !reached.has(p.name)) problems.push(`${m.name}'s ${p.name} reaches no layer: name it as the "prop" of one.`);
  }
  // Only when each copy has a part to be of: a circle is one of those.
  return problems.length ? problems : circles(maps.map((m) => ({ name: m.name, key: m.key, variants: [{ tree: m.tree }] })));
}

/** A part's looks, each a variant: every value of the first with every value of the next. @param {Pick<PartMap, "looks">} map @returns {Look[]} */
export const looksOf = (map) =>
  Object.entries(map.looks).reduce((all, [k, values]) => all.flatMap((l) => values.map((v) => ({ ...l, [k]: v }))), /** @type {Look[]} */ ([{}]));

/** A look with its names in the order of its part's: Figma's variant is found by them. @param {Look} look @param {Pick<PartMap, "looks"> | undefined} of @returns {Look} */
export const asPartHas = (look, of) => Object.fromEntries([...new Set([...Object.keys(of?.looks ?? {}), ...Object.keys(look)])].filter((k) => k in look).map((k) => [k, look[k]]));

/** @template T @param {T | ((look: Look) => T)} v @param {Look} look @returns {T} */
export const forLook = (v, look) => (typeof v === "function" ? /** @type {(look: Look) => T} */ (v)(look) : v);

/** A layer's element, from its part's. @param {string | undefined} at */
const within = (at) => (at ? `${MARKED} ${at}` : MARKED);

/** A copy, and how it is drawn where it is. @typedef {{ made: Layer, m: import("./measure.mjs").Measured, size: { width: number, height: number }, fill: boolean }} Copy */

/**
 * Says of each copy what is otherwise than in its part's own example, since Figma draws it as there.
 * @param {readonly Copy[]} copies @param {readonly import("./kit-format.mjs").Component[]} components
 */
export function besideTheirs(copies, components) {
  const px = (/** @type {{ width: number, height: number }} */ { width, height }) => `${Math.round(width)} by ${Math.round(height)}`;
  const turned = (/** @type {string} */ notes) => notes.includes("(transform)");
  for (const { made, m, size, fill } of copies) {
    const part = components.find((c) => c.key === made.of);
    const own = part?.variants.find((v) => lookName(v.look) === lookName(/** @type {Look} */ (made.look)));
    if (!part || !own) continue;
    const off = (/** @type {"width" | "height"} */ way) => Math.abs(size[way] - own.size[way]) > 1;
    const [here, there] = [coloursOf(m), coloursOf(own.tree)];
    const other = here.length !== there.length || here.some((v, i) => !alike(v.value, there[i].value));
    const differs = [
      ...((off("width") && !fill && !made.set && !made.slots) || off("height") ? [`its size (${px(size)}, there ${px(own.size)})`] : []),
      ...(other || (m.painted && m.path !== own.tree.path) ? ["its colours"] : []),
      ...((m.fields.opacity?.value ?? 1) !== (own.tree.fields.opacity?.value ?? 1) ? ["how much of it shows"] : []),
      ...(turned(m.notes.join()) !== turned(own.tree.note ?? "") ? ["its turn"] : []),
    ];
    if (differs.length) made.note = [made.note, `It isn't here as in its own example, by ${differs.join(" and ")}, and is drawn as there. Give ${part.name} a look for it.`].filter(Boolean).join(" ");
  }
}

/** The keyboard's ring, as every part calls it. */
const FOCUS = "focus-ring";

/** A part's element and all it holds, for each of its text layers. @param {MapLayer} l @returns {MapLayer[]} */
const flat = (l) => [l, ...(l.layers ?? []).flatMap(flat)];

/**
 * The layers whose elements an example doesn't have, each in a sentence.
 * @param {Page} page @param {string} root @param {MapLayer} tree @returns {Promise<string[]>}
 */
export function lostIn(page, root, tree) {
  /** @param {MapLayer} l @returns {MapLayer[]} */
  const every = (l) => [l, ...heldIn(l).flatMap(every)];
  const named = every(tree).filter((l) => l.at).map((l) => ({ name: l.name, find: within(l.at), says: `${root} ${l.at}` }));
  return page.evaluate(
    (named) =>
      named.flatMap(({ name, find, says }) => {
        try {
          return document.querySelector(find) ? [] : [`${name} isn't in its story: there is no ${says}.`];
        } catch {
          return [`${name} can't be looked for: ${says} isn't a selector.`];
        }
      }),
    named,
  );
}

/**
 * What the page is drawn on where the part stands, and at its root; and the element between that sets it anew, if one does.
 * @param {Page} page @param {string[]} names the tokens of its paper and its ink
 */
export const groundOf = (page, names) =>
  page.locator(MARKED).evaluate((el, names) => {
    const at = (/** @type {Element} */ e) => names.map((n) => getComputedStyle(e).getPropertyValue(n).trim()).join();
    const root = document.documentElement;
    let by;
    for (let e = el.parentElement; e && e !== root && !by; e = e.parentElement) {
      const name = names.find((n) => getComputedStyle(e).getPropertyValue(n) !== getComputedStyle(/** @type {Element} */ (e.parentElement)).getPropertyValue(n));
      if (name) by = `<${e.localName}${[...e.attributes].map((a) => ` ${a.name}="${a.value}"`).join("")}> sets ${name} again`;
    }
    return { root: at(root), here: at(el.parentElement ?? root), by };
  }, names);

/**
 * Puts a part's first words into its example, so that every look says the same: Figma has one default for a property in
 * all of a part's looks, and a width can only match if the words do.
 * @param {Page} page @param {string} root @param {PartMap} map
 */
export async function setWords(page, root, map) {
  for (const l of flat(map.tree)) {
    const words = l.kind === "text" && map.props.find((p) => p.name === l.prop)?.default;
    if (!words) continue;
    const pieces = await putWords(page, within(l.at), words);
    if (pieces !== 1) throw new Error(`${whose(l.name)} words aren't one piece of text of its own, but ${pieces}. Point "at" at the element that holds them.`);
  }
}

/** A part's place on the page. An inline part stands in a line of text, and is as tall as the line. @param {Page} page @param {string} root */
export const boxOf = (page, root) =>
  page.locator(root).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const over = s.display === "inline" && s.lineHeight !== "normal" ? (parseFloat(s.lineHeight) - r.height) / 2 : 0;
    return { x: r.x, y: r.y - over, width: r.width, height: r.height + 2 * over };
  });

/**
 * A part's layers in the look the page shows, measured and tied.
 * @param {{
 *   page: Page, map: PartMap, look: Look, variables: readonly Variable[], styles: Map<string, TextStyle>, parts: readonly PartMap[],
 *   lacks?: (font: string) => boolean, copies?: Copy[],
 * }} at `parts`: all the kit's, of which some are copied here; `lacks`: told of a font the words weren't drawn in, it says
 *   whether to go on without; `copies`: takes each copy as it is drawn here, to be held beside its part once that is measured
 * @returns {Promise<Layer>}
 */
export async function layersOf({ page, map, look, variables, styles, parts, lacks, copies = [] }) {
  const theme = /** @type {"Light" | "Dark"} */ (look.Theme);

  /** The elements other layers have: those of the map's, and those copies are found by. */
  const mapped = () => flat(map.tree).flatMap((l) => (l.at !== undefined ? [within(l.at)] : l.kind === "copy" ? parts.filter((p) => p.key === l.of).map((p) => `${MARKED} ${rootOf(p, l.look?.(look))}`) : []));

  /** The elements whose layers show all that is in them: copies, drawings and slots. @type {string[]} */
  const shown = map.tree.kind === "frame" ? [] : [MARKED];
  /** Those whose layers show the words in them. @type {string[]} */
  const told = [];

  /**
   * @param {MapLayer} l @param {Layer} [row] the layer it is in
   * @param {Partial<import("./places.mjs").Standing> & { own?: Layer["fields"], fills?: boolean, same?: boolean }} [there] how it stands
   *   in that one; `own`: how far from its sides, when it is out of its row; `fills`: it fills it; `same`: both are one element
   * @returns {Promise<Layer>}
   */
  const layer = async (l, row, { own, fills, same, hidden, clear, room, path, beyond = {} } = {}) => {
    const place = own ? "own" : l.place;
    /** @type {Layer} */
    const made = { name: l.name, kind: l.kind, ...(place ? { place } : {}), ...(hidden ? { hidden } : {}), fields: { ...own }, ...(l.prop ? { prop: l.prop } : {}) };
    const selector = within(l.at);
    // What is out of the row can't fill it.
    const fill = fills && (!place || place === "row");
    if (fill) made.fields.layoutSizingHorizontal = { value: "FILL", plain: "layout" };
    const unseen = { value: 0, plain: "nobody sees it where it is drawn (opacity, or visibility)" };
    if (l.kind === "copy") {
      const part = parts.find((p) => p.key === l.of);
      made.of = l.of;
      made.look = asPartHas(l.look ? l.look(look) : { Theme: theme }, part);
      if (l.set) made.set = l.set;
      for (const [name, held] of Object.entries(l.slots ?? {})) (made.slots ??= {})[name] = await hold(held);
      said(made, pulled(made, beyond, row));
      if (clear) made.fields.opacity = unseen;
      else if (path && !hidden) copies.push({ made, m: await measure(page, path, part?.tree.kind === "shape" ? "shape" : "frame"), size: await boxOf(page, path), fill: Boolean(fill || own) });
      return made;
    }
    const placeless = l.kind === "slot" && l.at === undefined;
    if (placeless && row) {
      for (const f of ["layoutMode", "counterAxisAlignItems", "itemSpacing"]) if (row.fields[f]) made.fields[f] = row.fields[f];
      const { layoutMode, height, top, bottom } = row.fields;
      if (fill && (layoutMode?.value === "HORIZONTAL" || height || (top && bottom))) made.fields.layoutSizingVertical = { value: "FILL", plain: "layout" };
    } else if (!l.bare) {
      if (l.kind === "shape") await drawing(l.name, selector);
      const lines = l.layers?.length === 1 && l.layers[0].kind === "text" && within(l.layers[0].at) === selector;
      const m = await tiesOf(page, selector, lines ? "lines" : l.kind === "slot" ? "frame" : l.kind, variables, theme).catch((cause) => {
        throw new Error(`${l.name} can't be drawn. ${cause.message.split("\n")[0]}`, { cause });
      });
      Object.assign(made.fields, m.fields);
      if (!m.painted && (l.kind !== "text" || m.fills.length)) made.fills = m.fills;
      if (!m.painted && l.kind !== "text") made.strokes = m.strokes;
      if (m.shadows) made.shadows = m.shadows;
      if (m.path) made.path = m.path;
      ringed(made, m, l);
      said(made, [...m.notes, ...pulled(made, beyond, row)]);
      if (l.wide) made.fields.width = { value: (await boxOf(page, selector)).width, plain: "it fills its place; this is the width it is drawn at" };
      if (l.kind === "text") {
        const { words, says } = await wordsOf(page, selector, { mapped: mapped(), whole: l.prop === undefined });
        made.words = words;
        if (!hidden) said(made, says);
        // The box shows as much of its own words as of itself, and wears what they do.
        if (same) delete made.fields.opacity;
        else {
          if (m.wears?.length) said(made, [`Their element has ${m.wears.join(" and ")}, which isn't drawn round words. Map it as a frame with its words in it.`]);
          if (!made.fields.width && m.its?.width) made.fields.width = m.its.width;
        }
        if (!made.fields.width && room) made.fields.width = { value: room, plain: "as wide as their element is drawn" };
        const family = String(made.fields.fontFamily?.value);
        const other = await otherFont(page, selector, family);
        if (other && !lacks?.(family)) {
          const why = `names ${family}, but the browser drew it in ${other}. Load the font in your examples, or install it on this computer, or its sizes would be another font's.`;
          throw new Error(`${l.name} ${why}`, { cause: new Error(why) });
        }
        const weight = Number(made.fields.fontWeight?.value);
        const has = await otherWeight(page, family, weight);
        if (has) {
          made.fields.fontWeight = { value: has.drawn, plain: `font-weight: ${weight}, which the page has no file for` };
          const how = has.thickened ? ". The browser thickens that itself, and Figma can't. Load that weight in your examples" : ", as the browser does";
          said(made, [`Its CSS asks for ${family} in ${weight}, and the page has it in ${has.has.join(" and ")} only: it is drawn in ${has.drawn}${how}.`]);
        }
        // Which side its lines stand to shows only where they have room.
        const kept = own?.left && own.right;
        if (fill || kept) delete made.fields.width;
        if (!fill && !kept && !made.fields.width) delete made.fields.textAlignHorizontal;
        if (l.style) styled(made, forLook(l.style, look));
      }
    }
    if (clear) made.fields.opacity = unseen;
    const boxed = ["frame", "slot"].includes(l.kind) && !placeless && !l.bare;
    if (boxed) await placeSizes(made, selector, { row, fill, beyond });
    const inside = await hold(l.layers ?? [], made, placeless ? undefined : selector);
    if (made.fields.layoutMode?.value === "HORIZONTAL" && inside.some((i) => !i.hidden && i.fields.layoutSizingHorizontal?.value === "FILL")) pack(made, "something in it takes what is left");
    // Figma gives a box with nothing in its row 100 by 100.
    if (boxed && !inside.some((i) => (i.place ?? "row") === "row" && !i.hidden)) drawnAt(made, await boxOf(page, selector), "nothing in it makes its size: this is as it is drawn", { fill, beyond });
    // What takes the rest of its row is as wide as that is.
    if (made.fields.layoutSizingHorizontal) delete made.fields.width;
    // The keyboard's ring is drawn over what a box holds, a shadow under it.
    const rings = made.layers ?? [];
    const under = rings.filter((r) => r.name !== FOCUS);
    if (inside.length || rings.length) made.layers = [...under, ...inside, ...rings.filter((r) => r.name === FOCUS)];
    return made;
  };

  /** Stops at a drawing that isn't one: Figma takes the markup of an <svg>, and nothing else. @param {string} name @param {string} selector */
  const drawing = async (name, selector) => {
    const [is, holds] = await page.locator(selector).first().evaluate((el) => [el.localName, el.querySelector("svg") !== null]);
    if (is !== "svg") throw new Error(`${name} is a drawing in its map (shape), and its element is <${is}>. ${holds ? 'Point "at" at the <svg> in it.' : "Only an <svg> can be drawn: map it as a frame."}`);
  };

  /**
   * Gives a layer the size it is drawn at, where it has none, and isn't as large as its place leaves it.
   * @param {Layer} made @param {{ width?: number, height?: number }} size @param {string} plain
   * @param {{ fill?: boolean, beyond: Record<string, number> }} there
   */
  const drawnAt = ({ fields }, size, plain, { fill, beyond }) => {
    for (const [field, near, far] of /** @type {const} */ ([["width", "Left", "Right"], ["height", "Top", "Bottom"]])) {
      const n = size[field];
      if (n === undefined || fields[field] || (field === "width" && fill) || (fields[near.toLowerCase()] && fields[far.toLowerCase()])) continue;
      fields[field] = { value: n - (beyond[near] ?? 0) - (beyond[far] ?? 0), plain };
    }
  };

  /**
   * The size of a box whose place makes it, not what it holds: one that shares its row, or is stretched. A part has no
   * place, so its width is its map's to say.
   * @param {Layer} made @param {string} selector @param {{ row?: Layer, fill?: boolean, beyond: Record<string, number> }} there
   */
  const placeSizes = async (made, selector, { row, ...there }) => {
    const { width, height } = await sizesOf(page, selector);
    /** What its place makes, and its own least doesn't. @param {{ drawn: number, held: number }} size @param {string} least */
    const placed = ({ drawn, held }, least) => (Math.abs(drawn - held) > 0.5 && !(Math.abs(Number(made.fields[least]?.value) - drawn) < 0.5) ? drawn : undefined);
    drawnAt(made, { width: row && placed(width, "minWidth"), height: placed(height, "minHeight") }, "its place makes its size: this is as it is drawn", there);
    const { fields } = made;
    const down = fields.layoutMode?.value === "VERTICAL";
    const { drawn, held } = down ? height : width;
    const free = down ? !fields.height && !(fields.top && fields.bottom) : !fields.width && !there.fill && !(fields.left && fields.right);
    if (free && Math.abs(drawn - held) <= 0.5) pack(made, "it is as long as what it holds");
  };

  /** A row with nothing to spread is packed, or Figma would leave its gap out. @param {Layer} made @param {string} why */
  const pack = ({ fields }, why) => {
    if (fields.primaryAxisAlignItems?.value === "SPACE_BETWEEN") fields.primaryAxisAlignItems = { value: "MIN", plain: `layout: ${why}, so there is nothing to spread` };
  };

  /** The element a part is found by, in a look as near this one as it has. @param {PartMap} part @param {Look} [of] */
  const rootOf = (part, of) => forLook(part.root, of ?? { ...looksOf(part)[0], Theme: theme });

  /**
   * What a layer holds, each where the browser has it.
   * @param {MapLayer[]} held @param {Layer} [row] @param {string} [box] the layer's element, if it has one of its own
   */
  const hold = async (held, row, box) => {
    /** A copy's element, when the map doesn't say. @param {MapLayer} l @returns {import("./places.mjs").Copied | undefined} */
    const copied = (l) => {
      const of = (/** @type {MapLayer} */ c) => {
        const part = c.kind === "copy" && c.at === undefined && parts.find((p) => p.key === c.of);
        return part ? rootOf(part, c.look?.(look)) : undefined;
      };
      const mine = of(l);
      const alike = held.filter((c) => mine && of(c) === mine);
      return mine ? { of: mine, nth: alike.indexOf(l), many: alike.length, parts: parts.filter((p) => p !== map).map((p) => rootOf(p)), beside: held.flatMap((c) => (c.at === undefined ? [] : [within(c.at)])) } : undefined;
    };
    /** @type {({ l: MapLayer } & Awaited<ReturnType<typeof placeOf>>)[]} */
    const found = [];
    for (const l of held) {
      const find = l.at === undefined && l.kind !== "text" ? copied(l) : within(l.at);
      found.push({ l, ...(find ? await placeOf(page, { find, box: box ?? null, root: MARKED, words: l.kind === "text" }) : { paint: 0 }) });
      // A slot with no place of its own is wherever its row has things.
      const at = l.kind === "slot" && l.at === undefined ? box : (found.at(-1)?.path ?? within(l.at));
      if (l.kind !== "frame" && at) (l.kind === "text" ? told : shown).push(at);
    }
    const { width, left, right, height, top, bottom, layoutSizingHorizontal } = row?.fields ?? {};
    const sized = (width || (left && right)) && (height || (top && bottom));
    const inRow = found.filter(({ l, out, fields, hidden }) => !hidden && (l.place ? l.place === "row" : !out || !fields));
    const inside = [];
    // Figma shares what is left of a row alike. Where the code doesn't, each is as wide as it is drawn.
    const sharing = inRow.filter((f) => f.share && f.share < 1);
    const even = Math.abs(sharing.reduce((n, f) => n + Number(f.share), 0) - 1) < 0.03 && sharing.every((f) => Math.abs(Number(f.wide) - Number(sharing[0].wide)) < 0.5);
    const between = [...new Set(found.flatMap((f) => f.between ?? []))];
    if (row && between.length) said(row, [`Its map has no frame for ${between.join(" and ")}, which ${between.length > 1 ? "have" : "has"} room, paint or a layout of ${between.length > 1 ? "their" : "its"} own: that isn't drawn.`]);
    for (const { l, paint, faded, altered, share = 0, out, moved, fields, ...there } of found) {
      // Moved, it can leave the row only when no other layer, and not the box, would take the room it leaves.
      const own = l.place || !(out || (sized && inRow.length === 1)) ? undefined : fields;
      // A box as wide as what it holds has no width to give.
      const gives = Boolean(width || (left && right) || layoutSizingHorizontal);
      // In a slot of a copy the row is the other part's, so the map is taken at its word.
      const fills = l.fill ? gives || !row : gives && (share === 1 || (share > 0 && even)) && l.kind !== "shape";
      const made = await layer(l, row, { ...there, own, fills, same: box === within(l.at) });
      if (faded !== undefined) said(made, [`What is round it is partly seen through (opacity: ${Math.round(faded * 100) / 100}), which isn't drawn. Give that element a layer.`]);
      if (altered) said(made, [`What is round it changes how it looks (${altered.join(", ")}), which isn't drawn.`]);
      if (l.fill && !fills) said(made, ["Its map has it fill its row (fill), which is as wide as what it holds: there is nothing left to fill."]);
      if (!l.place && !own) said(made, out ? ["Its CSS gives it a place of its own; it is drawn in the row."] : moved ? [`Its CSS moves it (${moved}); it is drawn where it was before that.`] : []);
      inside.push({ layer: made, paint, own: Boolean(own) });
    }
    return inOrder(inside);
  };

  /** @param {Layer} made @param {string[]} notes */
  const said = (made, notes) => {
    if (notes.length) made.note = [made.note, ...notes].filter(Boolean).join(" ");
  };

  /**
   * Takes off a layer's padding what a margin pulls out of the box it is in, where nobody sees that part of it: the box
   * hides it, or it shows nothing but what it holds. Otherwise it is said.
   * @param {Layer} made @param {Record<string, number>} beyond @param {Layer} [box] @returns {string[]}
   */
  const pulled = (made, beyond, box) =>
    Object.entries(beyond).flatMap(([side, n]) => {
      const field = `padding${side}`;
      const has = made.fields[field];
      const left = Math.round((Number(has?.value ?? 0) - n) * 100) / 100;
      const seen = !box?.fields.overflow && (made.fills?.length || made.shadows || made.strokes?.some((v) => v.value.a) || made.layers?.length);
      const by = Math.round(n * 100) / 100;
      if (!has || left < 0 || seen || made.fields[/Left|Right/.test(side) ? "width" : "height"]) return [`A margin puts ${by}px of it outside its box, which isn't drawn.`];
      if (left) made.fields[field] = { value: left, plain: `without the ${by}px outside its box: ${has.tie ? has.tie.replace("Size and type/", "") : has.plain}` };
      else delete made.fields[field];
      return [];
    });

  /**
   * Gives a layer the rings round it, each a layer of its own.
   * @param {Layer} made @param {import("./measure.mjs").Measured} m @param {MapLayer} l
   */
  const ringed = (made, m, l) => {
    const { over = 0 } = m;
    const taken = new Set((l.layers ?? []).map((c) => c.name));
    const free = (/** @type {string} */ name) => {
      let as = name;
      for (let n = 2; taken.has(as); n++) as = `${name}-${n}`;
      taken.add(as);
      return as;
    };
    /** @param {string} name @param {import("./rings.mjs").Ring} ring @returns {Layer} */
    const ring = (name, { fields: { strokeWeight, offset, ...rest }, strokes, half = [Infinity, Infinity] }) => {
      const away = Number(offset.value);
      const why = `${offset.tie ? `${offset.tie.replace("Size and type/", "")} is ${away}` : offset.plain}. Figma can't tie a layer's place`;
      const [x, y] = half.map((n) => Math.max(away, -n));
      const fields = { strokeWeight, ...rest, insetX: { value: x, plain: why }, insetY: { value: y - over, plain: over ? `${why}; measured from the line the letters sit in` : why } };
      return { name, kind: "frame", place: "outside", fields, strokes };
    };
    const rings = [...(m.rings ?? []).map((r) => ring(free("ring"), r)), ...(m.ring ? [ring(FOCUS, m.ring)] : [])];
    if (!rings.length) return;
    if (l.kind === "slot") return void m.notes.push("It has a ring round it, which isn't drawn: a slot holds only what is put in it.");
    if (made.fields.overflow && rings.some(({ fields: f }) => Number(f.insetX.value) + Number(f.strokeWeight.value) > 0)) {
      m.notes.push("Its ring lies outside it, and Figma hides that with all else that runs over its edge (overflow).");
    }
    made.layers = rings;
  };

  /**
   * Moves a text layer's type into its text style, the same wherever the style is used. Underlined, it is a style of its
   * own: "Body, underlined 2px thick, 4px below", with what the CSS sets of that.
   * @param {Layer} made @param {string} base
   */
  const styled = (made, base) => {
    const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, textCase, textDecoration, textDecorationThickness: thick, textDecorationOffset, ...rest } = made.fields;
    const set = [thick && !thick.plain?.includes("the browser's own") ? `${thick.value}px thick` : "", textDecorationOffset && !textDecorationOffset.plain?.includes("the browser's own") ? `${textDecorationOffset.value}px below` : ""].filter(Boolean).join(", ");
    const name = !textDecoration ? base : `${base}, ${textDecoration.value === "UNDERLINE" ? "underlined" : "struck through"}${set && ` ${set}`}`;
    const key = `style/${name}`;
    /** @type {TextStyle} */
    const style = { key, name, fields: /** @type {Record<TextField, import("./kit-format.mjs").Value<string | number>>} */ ({ fontFamily, fontSize, fontWeight, lineHeight, ...(letterSpacing ? { letterSpacing } : {}), ...(textCase ? { textCase } : {}), ...(textDecoration ? { textDecoration } : {}), ...(thick ? { textDecorationThickness: thick } : {}), ...(textDecorationOffset ? { textDecorationOffset } : {}) }) };
    const known = styles.get(key);
    /** @param {TextStyle} s */
    const type = (s) => JSON.stringify(Object.entries(s.fields).map(([f, { value, tie }]) => [f, value, tie]));
    if (known && type(known) !== type(style)) {
      throw new Error(`${made.name} has the text style ${name}, but not its size, line, weight, font, capitals, space between letters or underline. Give it a style of its own.`);
    }
    styles.set(key, style);
    made.fields = rest;
    made.style = key;
  };

  const tree = await layer(map.tree);
  const left = await leftOut(page, { shown, told, mapped: flat(map.tree).map((l) => within(l.at)) });
  if (left.length) said(tree, [`Its map leaves out ${left.join(", ").replace(/, (?=[^,]*$)/, " and ")}: no layer draws that.`]);
  return tree;
}

