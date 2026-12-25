// The kit: one file that holds everything Figma needs to draw a design system, and nothing else. The skill writes it
// from the code; the plugin draws it. Both check it here first, so a kit that would draw something wrong draws nothing.

/** The kit's format. A change that an older plugin can't read raises it. */
export const FORMAT = 2;

/**
 * A colour, each part from 0 to 1.
 * @typedef {{ r: number, g: number, b: number, a: number }} Rgba
 */
/**
 * A value on a layer: tied to a variable (its key), or plain, with the reason or the place in the code it comes from.
 * @template T
 * @typedef {{ value: T, tie: string, plain?: undefined } | { value: T, plain: string, tie?: undefined }} Value
 */
/**
 * A gradient in a straight line. How far along it a point of the layer lies is across * x + down * y + start, with x and
 * y from 0 to 1 over the layer; each stop is a colour at its place `at` along it, also from 0 to 1. Its colours are tied,
 * each by itself, and not the whole.
 * @typedef {{ across: number, down: number, start: number, stops: (Value<Rgba> & { at: number })[], tie?: undefined }} Gradient
 */
/**
 * A shadow: how far it is moved, how soft it is and how much further than its box it reaches; `inside`: it falls into the box.
 * @typedef {{ x: Value<number>, y: Value<number>, blur: Value<number>, spread: Value<number>, colour: Value<Rgba>, inside?: boolean }} Shadow
 */
/** @typedef {"Colour light" | "Colour dark" | "Size and type"} Collection */
/**
 * A token as a Figma variable. `value` is what Figma takes, or a link to another variable; `code` is the value as the
 * code writes it; `css` its CSS name, if it has one; `from` its entry in the project's tokens.
 * @typedef {{
 *   key: string, collection: Collection, name: string, type: "COLOR" | "FLOAT" | "STRING" | "BOOLEAN",
 *   value: Rgba | number | string | boolean | { link: string }, css: string | null, code: string | number,
 *   from: string, about: string, scopes: string[],
 * }} Variable
 */
/**
 * A token that isn't a variable, and why.
 * @typedef {{ from: string, css: string | null, reason: string }} Skipped
 */
/** @typedef {"fontFamily" | "fontSize" | "fontWeight" | "lineHeight"} TextField */
/**
 * A text style. An underline belongs here and not to a layer: Figma keeps a layer's own underline with its words, so
 * words that come from a property would have one underline in every look.
 * @typedef {{ key: string, name: string, fields: Record<TextField, Value<string | number>> & { letterSpacing?: Value<string | number>, textCase?: Value<string | number>, textDecoration?: Value<string | number>, textDecorationThickness?: Value<string | number>, textDecorationOffset?: Value<string | number> } }} TextStyle
 */
/** @typedef {Record<string, string>} Look */
/**
 * A layer. A `copy` is a copy `of` another part, in one of its looks, with its words `set`; a `slot` takes anything,
 * and `layers` is what it holds at first. `slots` is what a copy holds in its part's slots, by their property. `place` is where it sits: in its parent's row, centred over it, outside its box, or in a place of its `own`, which
 * its `fields` say: how far it is from the sides it keeps to (`left`, `right`, `top`, `bottom`), or from the middle
 * (`middleX`, `middleY`). Kept to both sides, it is as large as they leave it.
 * `prop` names the part's property that reaches it, `style` its text style, `path` its drawing. A shape with neither fills
 * nor strokes has its colours in its `path`. Its line lies inside its edge and takes room, unless `fields.strokeAlign`
 * says which side it is on: the code then draws it as a shadow, which takes none. Of its `fills` the last lies on top,
 * of its `shadows` the first.
 * @typedef {{
 *   name: string, kind: "frame" | "text" | "shape" | "copy" | "slot", hidden?: boolean, place?: "row" | "centred" | "outside" | "own",
 *   fields: Record<string, Value<number | string>>, fills?: (Value<Rgba> | Gradient)[], strokes?: Value<Rgba>[], shadows?: Shadow[],
 *   words?: string, prop?: string, style?: string, path?: string, of?: string, look?: Look,
 *   set?: Record<string, string>, slots?: Record<string, Layer[]>, note?: string, layers?: Layer[],
 * }} Layer
 */
/** @typedef {{ name: string, kind: "TEXT" | "SLOT", default?: string, offers?: string[] }} Prop */
/**
 * One look of a part: its size in the browser, how many pieces of text it holds, its picture and its layers.
 * @typedef {{ look: Look, size: { width: number, height: number }, texts: number, picture: string, tree: Layer }} Variant
 */
/**
 * @typedef {{
 *   key: string, name: string, level: "Atoms" | "Molecules" | "Organisms", about: string, story: string,
 *   props: Prop[], variants: Variant[],
 * }} Component
 */
/** @typedef {{ key: string, name: string, theme: "Light" | "Dark", tree: Layer }} Example */
/** The colours, by their key without its collection, that the parts are shown on and labelled in; `dark`: the dark theme's own, where it takes others. @typedef {{ paper: string, ink: string, dark?: { paper: string, ink: string } }} Ground */
/**
 * @typedef {{
 *   format: 2, project: string, version: string, commit: string, ground: Ground, chosenFonts: string[],
 *   variables: Variable[], skipped: Skipped[], textStyles: TextStyle[], components: Component[], examples: Example[],
 * }} Kit `chosenFonts`: the fonts a person chose, where the code's own come with a computer
 */

const LISTS = /** @type {const} */ (["chosenFonts", "variables", "skipped", "textStyles", "components", "examples"]);
const KIND = { COLOR: "object", FLOAT: "number", STRING: "string", BOOLEAN: "boolean" };

/** The colours a theme's looks are shown on and labelled in, by their keys. @param {Pick<Kit, "ground">} kit @param {string} theme */
export function standsOn({ ground }, theme) {
  const { paper, ink } = (theme === "Dark" && ground.dark) || ground;
  return { paper: `Colour ${theme.toLowerCase()}/${paper}`, ink: `Colour ${theme.toLowerCase()}/${ink}` };
}

/** Where Figma can offer a variable of each kind to someone choosing one. It refuses any other, and there a drawing would stop. @type {Record<"COLOR" | "FLOAT" | "STRING", string[]>} */
export const OFFERED = {
  COLOR: ["ALL_SCOPES", "ALL_FILLS", "FRAME_FILL", "SHAPE_FILL", "TEXT_FILL", "STROKE_COLOR", "EFFECT_COLOR"],
  FLOAT: ["ALL_SCOPES", "TEXT_CONTENT", "WIDTH_HEIGHT", "GAP", "CORNER_RADIUS", "STROKE_FLOAT", "OPACITY", "COLOR_OPACITY", "EFFECT_FLOAT", "FONT_WEIGHT", "FONT_SIZE", "LINE_HEIGHT", "LETTER_SPACING", "PARAGRAPH_SPACING", "PARAGRAPH_INDENT"],
  STRING: ["ALL_SCOPES", "TEXT_CONTENT", "FONT_FAMILY", "FONT_STYLE"],
};
const CALLED = { COLOR: "a colour", FLOAT: "a number", STRING: "words" };
/** The one of these places that stands for others of them, or is there twice: Figma refuses them together. */
const alone = (/** @type {string[]} */ scopes) =>
  scopes.length < 2 ? undefined
  : scopes.includes("ALL_SCOPES") ? "ALL_SCOPES"
  : scopes.includes("ALL_FILLS") && scopes.some((s) => /^(FRAME|SHAPE|TEXT)_FILL$/.test(s)) ? "ALL_FILLS"
  : scopes.find((s, i) => scopes.indexOf(s) < i);

/** Whether a value is still the web's: a number with a unit, or a sum or a reference Figma can't work out. */
export const webs = (/** @type {unknown} */ v) =>
  typeof v === "string" && (/^-?(\d+\.?\d*|\.\d+)(px|r?em|%|ch|lh|v[wh]|vmin|vmax|m?s)$/.test(v.trim()) || /\b(calc|var)\(/.test(v));

/** All the colours a layer is painted with, those of its gradients and shadows too. @param {Pick<Layer, "fills" | "strokes" | "shadows">} l */
export const coloursOf = ({ fills = [], strokes = [], shadows = [] }) => [...fills.flatMap((f) => ("stops" in f ? f.stops : [f])), ...strokes, ...shadows.map((s) => s.colour)];

/** A look in words: "Theme=Light, Fill=Step", as Figma names a variant. */
export const lookName = (/** @type {Look} */ look) =>
  Object.entries(look)
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");

/** Words the plugin keeps for what it draws round the parts: it finds everything in a file again by its key. */
const KEPT = ["stamp", "section", "example", "examples", "foundations"];
/** What is wrong with a part's key, with one to use instead. @param {{ key: string, name: string }} part @returns {string[]} */
export function wrongKey({ key, name }) {
  const wrong = !key ? "empty" : key.includes("/") ? `"${key}", and a key can't have a "/" in it` : KEPT.includes(key) ? `"${key}", a word the plugin keeps for itself` : "";
  const other = KEPT.includes(key) ? `${key}-part` : (key || name).toLowerCase().replace(/[^a-z\d]+/g, "-");
  return wrong ? [`${name}'s key is ${wrong}. Give it another, such as "${other}": its name can stay.`] : [];
}

/** A layer, in a kit or in the map a kit is made from, for its slots. @typedef {{ name: string, kind: string, prop?: string, layers?: Slotted[], slots?: Record<string, Slotted[]> }} Slotted */
/**
 * What is wrong with a part's slots, each in a sentence: one that no property reaches, or one inside another. Figma
 * takes a slot into a copy's, and makes a plain box of it without a word.
 * @param {string} part @param {Slotted} tree @returns {string[]}
 */
export function wrongSlots(part, tree) {
  /** @param {Slotted} l @param {(slot: Slotted) => string} [inside] what is to be said of a slot in here @returns {string[]} */
  const walk = (l, inside) => {
    const it = l.kind === "slot";
    const says = it && inside ? inside(l) : it && !l.prop ? `names no property. Give it one ("prop"), and list that in the part's "props" as a SLOT.` : "";
    const own = (/** @type {Slotted} */ s) => `inside the slot ${l.prop}: whoever fills that puts something else in its place. Make ${s.name} a "frame".`;
    const copys = (/** @type {string} */ name) => (/** @type {Slotted} */ s) => `inside ${l.name}'s slot ${name}, and Figma makes a plain box of a slot put there, which nobody can fill. Put what it holds straight into ${name}: people can fill that in every copy. Or, where something else has to fill ${s.prop}, make ${l.name} a "frame" with its layers.`;
    return [
      ...(says ? [`${part}: ${l.name} is a slot ${inside ? "" : "and "}${says}`] : []),
      ...(l.layers ?? []).flatMap((c) => walk(c, it ? own : inside)),
      ...Object.entries(l.slots ?? {}).flatMap(([name, held]) => held.flatMap((c) => walk(c, copys(name)))),
    ];
  };
  return walk(tree);
}

/** Whether a layer has this slot in it. @param {Layer} layer @param {string} name @returns {boolean} */
const hasSlot = (layer, name) => (layer.kind === "slot" && layer.prop === name) || [layer.layers ?? [], ...Object.values(layer.slots ?? {})].flat().some((l) => hasSlot(l, name));

/**
 * What is wrong with a kit, each in a sentence that names it: none when it can be drawn.
 * @param {unknown} given
 * @param {string} [project] the project the file belongs to, when it already has one
 * @returns {string[]}
 */
export function checkKit(given, project) {
  if (typeof given !== "object" || given === null || !("format" in given)) return ["This file isn't a kit: it has no format."];
  if (given.format !== FORMAT) return [`This kit is format ${given.format}; this plugin reads format ${FORMAT}. Get the newer of the two.`];
  const missing = LISTS.filter((l) => !Array.isArray(/** @type {Record<string, unknown>} */ (given)[l]));
  if (missing.length) return [`This kit has no ${missing.join(", no ")}.`];
  const kit = /** @type {Kit} */ (given);
  if (project !== undefined && kit.project !== project) {
    return [`This kit is ${kit.project}'s, and this file is ${project}'s. Open the kit in a file of its own.`];
  }

  /** @type {string[]} */
  const problems = [];
  const variables = byKey(kit.variables, problems);
  const styles = byKey(kit.textStyles, problems);
  const parts = byKey(kit.components, problems);
  byKey(kit.examples, problems);

  const { paper, ink, dark = { paper, ink } } = kit.ground ?? {};
  const lost = [["light", paper], ["light", ink], ["dark", dark.paper], ["dark", dark.ink]].filter(([theme, name]) => !variables.has(`Colour ${theme}/${name}`));
  for (const name of new Set(lost.map(([, name]) => name))) problems.push(`The parts are shown on a paper and in an ink (ground), and ${name} isn't a colour in the kit.`);
  if (!kit.textStyles.length) problems.push("The kit has no text style, and the names on the page are written in one. Add a part with words in it.");
  for (const v of kit.variables) {
    if (typeof v.value === "object" && "link" in v.value) {
      if (!variables.has(v.value.link)) problems.push(`${v.key} is linked to ${v.value.link}, which isn't in the kit.`);
    } else if (webs(v.value)) problems.push(`${v.key} is ${v.value}: Figma needs it as a plain number.`);
    else if (typeof v.value !== KIND[v.type] || Number.isNaN(v.value)) problems.push(`${v.key} is ${v.value}, which isn't a ${v.type}.`);
    // Figma offers a true or false everywhere and takes nothing else, so its scopes aren't read.
    const odd = v.type === "BOOLEAN" ? [] : v.scopes.filter((s) => !OFFERED[/** @type {keyof typeof OFFERED} */ (v.type)].includes(s));
    if (odd.length && v.type !== "BOOLEAN") problems.push(`${v.key} has ${odd.join(" and ")} in its scopes, and Figma offers ${CALLED[v.type]} only in ${OFFERED[v.type].join(", ")}.`);
    else if (v.type !== "BOOLEAN" && alone(v.scopes)) problems.push(`${v.key} has ${v.scopes.join(" and ")} in its scopes, and Figma doesn't take them together. Give it ${alone(v.scopes)} alone.`);
  }
  for (const [here, there] of [["Colour light", "Colour dark"], ["Colour dark", "Colour light"]]) {
    const names = new Set(kit.variables.filter((v) => v.collection === there).map((v) => v.name));
    for (const v of kit.variables) {
      if (v.collection === here && !names.has(v.name)) problems.push(`${v.name} is in ${here} and not in ${there}.`);
    }
  }

  /** @param {string} where @param {string} field @param {Value<unknown>} v */
  const value = (where, field, v) => {
    if (webs(v.value)) problems.push(`${where}: ${field} is ${v.value}. Figma needs it as a plain number.`);
    if (v.tie === undefined && !v.plain) problems.push(`${where}: ${field} is neither tied to a variable nor explained.`);
    if (v.tie !== undefined && !variables.has(v.tie)) problems.push(`${where}: ${field} is tied to ${v.tie}, which isn't in the kit.`);
  };
  for (const s of kit.textStyles) for (const [f, v] of Object.entries(s.fields)) value(`The text style ${s.name}`, f, v);

  /** The number a variable comes to, through its links. @param {string | undefined} key @param {number} [steps] @returns {number | undefined} */
  const numberOf = (key, steps = 0) => {
    const v = variables.get(key ?? "")?.value;
    if (typeof v === "object" && "link" in v) return steps > variables.size ? undefined : numberOf(v.link, steps + 1);
    return typeof v === "number" ? v : undefined;
  };

  /** @param {string} where @param {Layer} layer @param {Prop[]} props */
  const walk = (where, layer, props) => {
    for (const [f, v] of Object.entries(layer.fields)) value(where, `${layer.name}'s ${f}`, v);
    for (const v of layer.fills ?? []) {
      if (!("stops" in v)) {
        value(where, `${layer.name}'s fill`, v);
        continue;
      }
      for (const [i, s] of v.stops.entries()) value(where, `${layer.name}'s fill, its colour ${i + 1},`, s);
      const places = v.stops.map((s) => s.at);
      if (places.length < 2 || places.some((at, i) => !(at >= (places[i - 1] ?? 0) && at <= 1))) problems.push(`${where}: ${layer.name}'s gradient has its colours at ${places.join(", ") || "no place"}. Figma takes two or more, in their order, from 0 to 1.`);
    }
    for (const { colour, inside, ...s } of layer.shadows ?? []) for (const [f, v] of Object.entries({ ...s, colour })) value(where, `${layer.name}'s ${inside ? "inner " : ""}shadow's ${f}`, v);
    for (const v of layer.strokes ?? []) value(where, `${layer.name}'s line`, v);
    const seen = layer.fields.opacity;
    const given = numberOf(seen?.tie);
    if (given !== undefined && Math.abs(given - Number(seen.value) * 100) > 0.01) {
      problems.push(`${where}: ${layer.name}'s opacity is ${seen.value}, tied to ${seen.tie}, which is ${given}. Figma takes a variable's number there as hundredths: it has to be ${Math.round(Number(seen.value) * 1e6) / 1e4}.`);
    }
    if (layer.place === "outside") {
      const missing = ["strokeWeight", "insetX", "insetY"].filter((f) => !layer.fields[f]);
      if (missing.length) problems.push(`${where}: ${layer.name} is a line outside its part, and has no ${missing.join(" and ")}.`);
    }
    if (layer.place === "own") {
      const missing = [["left", "right", "middleX"], ["top", "bottom", "middleY"]].filter((sides) => !sides.some((f) => layer.fields[f]));
      if (missing.length) problems.push(`${where}: ${layer.name} has a place of its own, and doesn't say how far it is from ${missing.map(([a, b]) => `the ${a} or the ${b}`).join(", or from ")}.`);
    }
    if (layer.place && layer.place !== "row" && Object.values(layer.fields).some((v) => v.value === "FILL")) problems.push(`${where}: ${layer.name} fills its row, and isn't in it.`);
    if (layer.style !== undefined && !styles.has(layer.style)) problems.push(`${where}: ${layer.name} has the text style ${layer.style}, which isn't in the kit.`);
    if (layer.prop !== undefined && !props.some((p) => p.name === layer.prop)) problems.push(`${where}: ${layer.name} is reached by ${layer.prop}, which isn't one of its properties.`);
    if (layer.prop !== undefined && layer.fields.textDecoration) problems.push(`${where}: ${layer.name} is underlined and reached by ${layer.prop}. Figma would underline every look: put the underline in a text style.`);
    if (layer.kind === "copy") {
      const of = parts.get(layer.of ?? "");
      const look = lookName(layer.look ?? {});
      if (!of) problems.push(`${where}: ${layer.name} is a copy of ${layer.of}, which isn't in the kit.`);
      else if (!of.variants.some((v) => lookName(v.look) === look)) problems.push(`${where}: ${layer.name} is a copy of ${of.name} in a look it doesn't have (${look}). It has ${of.variants.map((v) => `(${lookName(v.look)})`).join(", ")}.`);
      const tree = of?.variants.find((v) => lookName(v.look) === look)?.tree;
      for (const [kind, names] of /** @type {const} */ ([["TEXT", Object.keys(layer.set ?? {})], ["SLOT", Object.keys(layer.slots ?? {})]])) {
        for (const n of names) {
          if (of && !of.props.some((p) => p.kind === kind && p.name === n)) problems.push(`${where}: ${layer.name} sets ${n}, which isn't ${kind === "TEXT" ? "words" : "a slot"} of ${of.name}.`);
          else if (of && tree && kind === "SLOT" && !hasSlot(tree, n)) problems.push(`${where}: ${layer.name} fills ${n}, and ${of.name} has no such slot in the look it copies (${look}).`);
        }
      }
    }
    for (const list of [layer.layers ?? [], ...Object.values(layer.slots ?? {})]) {
      const names = new Set();
      for (const l of list) {
        if (names.has(l.name)) problems.push(`${where}: ${layer.name} holds ${l.name} twice. Each layer needs a name of its own.`);
        names.add(l.name);
        walk(where, l, props);
      }
    }
  };
  const gives = (/** @type {{ look: Look }} */ v) => Object.keys(v.look).sort().join();
  for (const c of kit.components) {
    const looks = new Set();
    problems.push(...wrongKey(c));
    const odd = c.variants.find((v) => gives(v) !== gives(c.variants[0]));
    if (odd) problems.push(`${c.name}'s looks don't all give the same properties: one is ${lookName(odd.look)}, another ${lookName(c.variants[0].look)}. Figma can't read such a part.`);
    // The same in each look, and said once.
    problems.push(...new Set(c.variants.flatMap((v) => wrongSlots(c.name, v.tree))));
    for (const p of c.props) for (const o of p.offers ?? []) if (!parts.has(o)) problems.push(`${c.name}'s ${p.name} offers ${o}, which isn't in the kit.`);
    for (const v of c.variants) {
      const look = lookName(v.look);
      if (looks.has(look)) problems.push(`${c.name} has the look ${look} twice.`);
      else walk(`${c.name}, ${look}`, v.tree, c.props);
      looks.add(look);
    }
  }
  for (const e of kit.examples) walk(`The example ${e.name}`, e.tree, []);
  if (!problems.length) problems.push(...circles(kit.components));
  return problems;
}

/**
 * Things by their key; a key used twice is a problem.
 * @template {{ key: string }} T
 * @param {T[]} things
 * @param {string[]} problems
 */
function byKey(things, problems) {
  /** @type {Map<string, T>} */
  const map = new Map();
  for (const t of things) {
    if (map.has(t.key)) problems.push(`${t.key} is in the kit twice.`);
    map.set(t.key, t);
  }
  return map;
}

/**
 * What a layer holds: its own layers, and what a copy has in its slots.
 * @template {{ layers?: T[], slots?: Record<string, T[]> }} T
 * @param {T} l @returns {T[]}
 */
export const heldIn = (l) => [...(l.layers ?? []), ...Object.values(l.slots ?? {}).flat()];

/** A layer, in a kit or in the map a kit is made from, for the parts in it. @typedef {{ kind: string, of?: string, layers?: Holds[], slots?: Record<string, Holds[]> }} Holds */
/** @typedef {{ key: string, name: string, variants: { tree: Holds }[] }} Made */
/** The parts a part is made of, whatever its look. @param {Made} c */
export function madeOf(c) {
  /** @type {Set<string>} */
  const of = new Set();
  const walk = (/** @type {Holds} */ l) => {
    if (l.kind === "copy" && l.of) of.add(l.of);
    heldIn(l).forEach(walk);
  };
  for (const v of c.variants) walk(v.tree);
  return of;
}

/**
 * The parts, each after those it is made of: the order to draw them in. A part made of itself has no such order.
 * @template {Made} T
 * @param {T[]} components
 */
export function insideOut(components) {
  /** @type {T[]} */
  const done = [];
  let left = [...components];
  while (left.length) {
    const ready = left.filter((c) => [...madeOf(c)].every((k) => !left.some((l) => l.key === k)));
    if (!ready.length) return { order: done, stuck: left };
    done.push(...ready);
    left = left.filter((c) => !ready.includes(c));
  }
  return { order: done, stuck: left };
}

/** What is wrong when parts are made of each other. @param {Made[]} components @returns {string[]} */
export function circles(components) {
  const { stuck } = insideOut(components);
  if (!stuck.length) return [];
  return [`${stuck.map((c) => c.name).join(" and ")} can't be drawn: ${stuck.length > 1 ? "each is made of the other" : "it is made of itself"}.`];
}
