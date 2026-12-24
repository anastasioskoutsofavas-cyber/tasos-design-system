// Where a layer stands when its CSS takes it out of the row. Which sides it keeps its distance from is found by asking the
// page: make the box that holds it larger, and see what stays. It works through wrappers, margins, shares of a size and
// moves, which reading the CSS would not.
import { declarations } from "./measure.mjs";

/** @typedef {import("playwright").Page} Page */
/** @typedef {"left" | "right" | "middleX" | "top" | "bottom" | "middleY"} Side */
/**
 * A copy whose place in the code the map leaves out: the `nth` of `many` whose elements are `of` its part. One in another
 * of the `parts`, or in a layer `beside` it, is theirs.
 * @typedef {{ of: string, nth: number, many: number, parts: string[], beside: string[] }} Copied
 */

/**
 * Runs in the page.
 * @param {{ find: string | Copied, box: string | null, root: string, words: boolean }} what `box`: the element of the
 *   layer that holds it, if it has one; `words`: it is its element's own words
 * @returns {{ paint: number, out?: boolean, path?: string, set?: Side[], sides?: Partial<Record<Side, number>> }} `paint`: how
 *   late the browser paints it; `out`: it is out of the row; `path`: what takes it out, and which sides are `set` on that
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
  for (let e = el; e && e !== (inside ? box : one(root)); e = e.parentElement) {
    const s = getComputedStyle(e);
    if (/absolute|fixed/.test(s.position)) out = e;
    const inRow = /flex|grid/.test(e.parentElement ? getComputedStyle(e.parentElement).display : "");
    const raised = s.position !== "static" || s.opacity !== "1" || [s.transform, s.translate, s.scale, s.rotate, s.filter].some((v) => v !== "none");
    // The outermost says: what is in it is painted with it.
    if (raised || (inRow && s.zIndex !== "auto")) paint = (parseInt(s.zIndex) || 0) + 0.5;
  }
  // One that isn't drawn stands nowhere, and a box that isn't has no sides.
  if (!el?.getClientRects().length || !out) return { paint };
  if (!box?.getClientRects().length || !inside) return { paint, out: true };

  const own = [...el.childNodes].filter((n) => words && n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
  const px = (/** @type {Element} */ e, /** @type {string[]} */ ...names) => names.reduce((n, p) => n + parseFloat(getComputedStyle(e).getPropertyValue(p)), 0);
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
    let block = el;
    while (getComputedStyle(block).display === "inline" && block.parentElement) block = block.parentElement;
    const b = block.getBoundingClientRect();
    return { ...e, left: b.left + px(block, "padding-left", "border-left-width"), right: b.right - px(block, "padding-right", "border-right-width") };
  };
  /** How far each of its edges is from the box's. @returns {Record<string, number>} */
  const now = () => {
    const [a, b] = [mine(), edges(box)];
    return { left: a.left - b.left, right: b.right - a.right, top: a.top - b.top, bottom: b.bottom - a.bottom };
  };

  const size = () => [box.getBoundingClientRect().width, box.getBoundingClientRect().height];
  const [before, small] = [now(), size()];
  const was = box.getAttribute("style");
  const MORE = 8;
  // A box in a line of text has no width of its own to change.
  const larger = getComputedStyle(box).display === "inline" ? ["padding-right", "padding-bottom"] : ["width", "height"];
  /** @type {[string, string][]} */
  const to = [...larger.map((p) => /** @type {[string, string]} */ ([p, `${px(box, p) + MORE}px`])), ["flex", "none"], ["min-width", "0"], ["max-width", "none"], ["min-height", "0"], ["max-height", "none"]];
  for (const [p, v] of to) box.style.setProperty(p, v, "important");
  const [after, large] = [now(), size()];
  if (was === null) box.removeAttribute("style");
  else box.setAttribute("style", was);

  /** @type {Partial<Record<Side, number>>} */
  const sides = {};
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
  }
  const typed = out.computedStyleMap();
  const set = /** @type {Side[]} */ (["left", "right", "top", "bottom"].filter((side) => String(typed.get(side)) !== "auto"));
  const steps = [];
  for (let e = out; e.parentElement; e = e.parentElement) steps.unshift(`:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`);
  return { paint, out: true, path: [":root", ...steps].join(" > "), set, sides };
}

/**
 * How late a layer is painted, whether its CSS takes it out of the row, and then how far it is from the sides it keeps to,
 * or from the middle. There are no such `fields` where the box that holds it has no element of its own to measure from.
 * @param {Page} page @param {Parameters<typeof standing>[0]} what
 * @returns {Promise<{ paint: number, out: boolean, fields?: Record<string, import("./kit-format.mjs").Value<number>> }>}
 */
export async function placeOf(page, what) {
  const { paint, out = false, path, set = [], sides } = await page.evaluate(standing, what);
  if (!path || !sides) return { paint, out };
  const wrote = await declarations(page, path);
  const fields = Object.entries(sides).map(([side, n]) => {
    const by = [side, .../left|right|middleX/.test(side) ? ["left", "right"] : ["top", "bottom"]].find((s) => set.includes(/** @type {Side} */ (s)));
    return [side, { value: Math.round(n * 100) / 100 + 0, plain: `${by ? wrote(by) : "measured where it is drawn"}. Figma can't tie a layer's place` }];
  });
  return { paint, out, fields: Object.fromEntries(fields) };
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
