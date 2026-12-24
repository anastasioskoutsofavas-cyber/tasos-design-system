// Where a layer stands in the box that holds it: whether it fills it, and where it is when its CSS takes it out of the row,
// or moves it from there. Both are found by asking the page: make the box larger, and see what grows and what stays. It
// works through wrappers, margins, shares of a size and moves, which reading the CSS would not.
import { declarations } from "./measure.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {"left" | "right" | "middleX" | "top" | "bottom" | "middleY"} Side */
/** @typedef {{ path: string, css: string }} From a CSS property, and the element that has it */
/**
 * A copy whose place in the code the map leaves out: the `nth` of `many` whose elements are `of` its part. One in another
 * of the `parts`, or in a layer `beside` it, is theirs.
 * @typedef {{ of: string, nth: number, many: number, parts: string[], beside: string[] }} Copied
 */

/**
 * Runs in the page.
 * @param {{ find: string | Copied, box: string | null, root: string, words: boolean }} what `box`: the element of the
 *   layer that holds it, if it has one; `words`: it is its element's own words
 * @returns {{ paint: number, faded?: number, grows?: boolean, beyond?: Record<string, number>, out?: boolean, moves?: From[], sides?: Partial<Record<Side, number>>, by?: Partial<Record<Side, From>> }}
 *   `paint`: how late the browser paints it; `faded`: how much of it the elements between leave to see; `grows`: it is in the row, and gets all the width its box gets, which shows;
 *   `beyond`: how much of it a margin pulls out of the box, at which side; `out`: it is out of the row; `moves`: in the
 *   row, but moved from its place there, by these; `by`: what puts it as far from a side as it is
 */
function standing({ find, box: at, root, words }) {
  const one = (/** @type {string} */ s) => document.querySelector(s);
  const box = /** @type {HTMLElement | null} */ (at === null ? null : one(at));
  const copied = (/** @type {Copied} */ { of, nth, many, parts, beside }) => {
    const theirs = beside.map(one);
    const all = [...(box?.querySelectorAll(of) ?? [])].filter((e) => {
      if (theirs.includes(e)) return false;
      for (let p = e.parentElement; p && p !== box; p = p.parentElement) if (theirs.includes(p) || parts.some((s) => p?.matches(s))) return false;
      return true;
    });
    return all.length === many ? all[nth] : null;
  };
  const el = typeof find === "string" ? one(find) : copied(find);
  const inside = box?.contains(el);
  /** @type {Element | null} */
  let out = null;
  let paint = 0;
  let faded = 1;
  /** @type {HTMLElement[]} */
  const chain = [];
  for (let e = el; e && e !== (inside ? box : one(root)); e = e.parentElement) {
    chain.push(/** @type {HTMLElement} */ (e));
    const s = getComputedStyle(e);
    if (e !== el) faded *= Number(s.opacity);
    if (/absolute|fixed/.test(s.position)) out = e;
    const inRow = /flex|grid/.test(e.parentElement ? getComputedStyle(e.parentElement).display : "");
    const raised = s.position !== "static" || s.opacity !== "1" || [s.transform, s.translate, s.scale, s.rotate, s.filter].some((v) => v !== "none");
    // The outermost says: what is in it is painted with it.
    if (raised || (inRow && s.zIndex !== "auto")) paint = (parseInt(s.zIndex) || 0) + 0.5;
  }
  // One that isn't drawn stands nowhere.
  if (!el?.getClientRects().length) return { paint };

  /** What is measured while an element has other styles, for a moment. @template T @param {HTMLElement} e @param {Record<string, string>} styles @param {() => T} measure */
  const given = (e, styles, measure) => {
    const was = e.getAttribute("style");
    for (const [p, v] of Object.entries(styles)) e.style.setProperty(p, v, "important");
    const found = measure();
    if (was === null) e.removeAttribute("style");
    else e.setAttribute("style", was);
    return found;
  };
  const auto = (/** @type {Element} */ e, /** @type {string} */ side) => String(e.computedStyleMap().get(side)) === "auto";
  const pathOf = (/** @type {Element} */ of) => {
    const steps = [];
    for (let e = of; e.parentElement; e = e.parentElement) steps.unshift(`:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`);
    return [":root", ...steps].join(" > ");
  };
  const spot = () => [el.getBoundingClientRect().x, el.getBoundingClientRect().y];
  // What moves it from where the layout puts it, across or down: each is taken out for a moment.
  const moves = (out ? [] : chain).flatMap((e) => {
    const s = getComputedStyle(e);
    /** @type {{ to: Record<string, string>, names: string[] }[]} */
    const ways = [
      ...(s.translate === "none" ? [] : [{ to: { translate: "none" }, names: ["translate", "translate"] }]),
      ...(/^matrix\(1, 0, 0, 1,/.test(s.transform) ? [{ to: { transform: "none" }, names: ["transform", "transform"] }] : []),
      ...(s.position === "relative" ? [{ to: { inset: "auto" }, names: [auto(e, "left") ? "right" : "left", auto(e, "top") ? "bottom" : "top"] }] : []),
    ];
    return ways.flatMap(({ to, names }) => {
      const [is, was] = [spot(), given(e, to, spot)];
      return names.flatMap((css, way) => (Math.abs(is[way] - was[way]) < 0.5 ? [] : [{ way, path: pathOf(e), css }]));
    });
  });
  const how = { paint, ...(faded < 1 ? { faded } : {}), ...(out ? { out: true } : moves.length ? { moves } : {}) };
  // A box that isn't drawn has no sides.
  if (!box?.getClientRects().length || !inside) return how;

  const own = [...el.childNodes].filter((n) => words && n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
  const px = (/** @type {Element} */ e, /** @type {string[]} */ ...names) => names.reduce((n, p) => n + parseFloat(getComputedStyle(e).getPropertyValue(p)), 0);
  /** The block an element's words stand in. */
  const blockOf = (/** @type {Element} */ e) => {
    let block = e;
    while (getComputedStyle(block).display === "inline" && block.parentElement) block = block.parentElement;
    return block;
  };
  const size = () => [box.getBoundingClientRect().width, box.getBoundingClientRect().height];
  const MORE = 8;
  // A box in a line of text has no width of its own to change.
  const larger = getComputedStyle(box).display === "inline" ? ["padding-right", "padding-bottom"] : ["width", "height"];
  const free = { flex: "none", "min-width": "0", "max-width": "none", "min-height": "0", "max-height": "none" };
  /** What is measured while the box is larger, for a moment. @template T @param {() => T} measure @returns {T} */
  const grown = (measure) => given(box, { ...free, ...Object.fromEntries(larger.map((p) => [p, `${px(box, p) + MORE}px`])) }, measure);

  if (!out) {
    const block = words ? blockOf(el) : el;
    const wide = () => block.getBoundingClientRect().width;
    // Words at the start of their block stand there however wide it is.
    const range = document.createRange();
    range.selectNodeContents(el);
    const shows = !words || (block !== box && /center|right|end/.test(getComputedStyle(el).textAlign) && block.clientWidth - px(block, "padding-left", "padding-right") - range.getBoundingClientRect().width > 1);
    const grows = shows && Math.abs(grown(wide) - wide() - MORE) < 0.5;
    const [a, b] = [el.getBoundingClientRect(), box.getBoundingClientRect()];
    const past = { Left: b.left + px(box, "border-left-width") - a.left, Right: a.right - b.right + px(box, "border-right-width"), Top: b.top + px(box, "border-top-width") - a.top, Bottom: a.bottom - b.bottom + px(box, "border-bottom-width") };
    const beyond = Object.fromEntries(Object.entries(past).filter(([side, n]) => !moves.length && n > 0.5 && chain.some((e) => px(e, `margin-${side.toLowerCase()}`) < 0)));
    Object.assign(how, grows ? { grows } : {}, Object.keys(beyond).length ? { beyond } : {});
    if (!moves.length) return how;
  }
  const set = ["left", "right", "top", "bottom"].filter((side) => out && !auto(out, side));
  /** A layer's edges in Figma, where words, and a box that stands in a line of them, are as tall as the line. @param {Element} e @param {Range} [range] */
  const edges = (e, range) => {
    const r = (range ?? e).getBoundingClientRect();
    const s = getComputedStyle(e);
    const letters = range ? range.getClientRects()[0].height : r.height - px(e, "padding-top", "padding-bottom", "border-top-width", "border-bottom-width");
    const room = ((range || (s.display === "inline" && !e.matches("svg,img,video,canvas"))) && parseFloat(s.lineHeight) - letters) || 0;
    // Half of the line's room is over the letters, down to a whole pixel of the screen.
    const over = Math.floor((room / 2) * devicePixelRatio) / devicePixelRatio;
    return { left: r.left, right: r.right, top: r.top - over, bottom: r.bottom + room - over };
  };
  const mine = () => {
    if (!own.length) return edges(el);
    const range = document.createRange();
    range.setStartBefore(own[0]);
    range.setEndAfter(own[own.length - 1]);
    const e = edges(el, range);
    const lines = new Set([...range.getClientRects()].filter((r) => r.width).map((r) => Math.round(r.top)));
    if (lines.size < 2 && getComputedStyle(el).textOverflow !== "ellipsis") return e;
    // Words that break, or are cut short, do so at the edges of their block.
    const block = blockOf(el);
    const b = block.getBoundingClientRect();
    return { ...e, left: b.left + px(block, "padding-left", "border-left-width"), right: b.right - px(block, "padding-right", "border-right-width") };
  };
  /** How far each of its edges is from the box's. @returns {Record<string, number>} */
  const now = () => {
    const [a, b] = [mine(), edges(box)];
    return { left: a.left - b.left, right: b.right - a.right, top: a.top - b.top, bottom: b.bottom - a.bottom };
  };

  const [before, small] = [now(), size()];
  const [after, large] = grown(() => [now(), size()]);

  /** @type {Partial<Record<Side, number>>} */
  const sides = {};
  /** @type {Partial<Record<Side, From>>} */
  const by = {};
  for (const [way, [near, far, middle]] of /** @type {[Side, Side, Side][]} */ ([["left", "right", "middleX"], ["top", "bottom", "middleY"]]).entries()) {
    const grew = large[way] - small[way];
    // Some boxes won't grow: then it is as far from their start as it is drawn.
    const [a, b] = [near, far].map((side) => (grew > MORE / 2 ? Math.abs(after[side] - before[side]) : side === near ? 0 : MORE));
    const alike = Math.abs(a - b) < 0.5;
    // As large as it was, and half of what is new on either side of it.
    if (alike && Math.abs(a + b - grew) < 0.5) sides[middle] = (before[near] - before[far]) / 2;
    else {
      // One that keeps its distance from both is as large as they leave it.
      if (alike || a < b) sides[near] = before[near];
      if (alike || b < a) sides[far] = before[far];
    }
    for (const side of [near, far, middle].filter((s) => s in sides)) {
      const css = [side, near, far].find((s) => s !== middle && set.includes(s));
      const from = out && css ? { path: pathOf(out), css } : moves.find((m) => m.way === way);
      if (from) by[side] = from;
    }
  }
  return { ...how, sides, by };
}

/**
 * How late a layer is painted; how much of it what is round it leaves to see (`faded`); whether it `grows` with its box, and how much of it a margin pulls out of that (`beyond`);
 * whether its CSS takes it `out` of the row, or what moves it (`moved`) from its place there, and then how far it is from
 * the sides it keeps to, or from the middle. There are no such `fields` where the box that holds it has no element of its
 * own to measure from.
 * @param {Page} page @param {Parameters<typeof standing>[0]} what
 * @returns {Promise<{ paint: number, faded?: number, grows?: boolean, beyond?: Record<string, number>, out?: boolean, moved?: string, fields?: Record<string, import("./kit-format.mjs").Value<number>> }>}
 */
export async function placeOf(page, what) {
  const { moves = [], sides, by = {}, ...how } = await page.evaluate(standing, what);
  /** @type {Map<string, (css: string) => string>} */
  const written = new Map();
  for (const { path } of [...moves, ...Object.values(by)]) if (!written.has(path)) written.set(path, await declarations(page, path));
  const says = (/** @type {From} */ { path, css }) => written.get(path)?.(css);
  const moved = [...new Set(moves.map(says))].join(", ");
  const fields = Object.entries(sides ?? {}).map(([side, n]) => {
    const from = by[/** @type {Side} */ (side)];
    return [side, { value: Math.round(n * 100) / 100 + 0, plain: `${from ? says(from) : "measured where it is drawn"}. Figma can't tie a layer's place` }];
  });
  return { ...how, ...(moved ? { moved } : {}), ...(sides ? { fields: Object.fromEntries(fields) } : {}) };
}

/**
 * What a box holds, in the order the browser paints it: what stands in the row keeps its order, and each layer out of it
 * comes after the last of them that it covers.
 * @template T @param {{ layer: T, paint: number, own: boolean }[]} held @returns {T[]}
 */
export function inOrder(held) {
  const all = held.map((h, i) => ({ ...h, i }));
  const row = all.filter((h) => !h.own);
  const over = (/** @type {{ paint: number, i: number }} */ a, /** @type {{ paint: number, i: number }} */ b) => a.paint - b.paint || a.i - b.i;
  const free = all.filter((h) => h.own).sort(over);
  const after = free.map((h) => row.map((r) => over(h, r) > 0).lastIndexOf(true));
  return [-1, ...row.keys()].flatMap((at) => [...(at < 0 ? [] : [row[at].layer]), ...free.filter((_, i) => after[i] === at).map((h) => h.layer)]);
}
