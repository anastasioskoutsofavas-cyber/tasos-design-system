// What paints a box without being one colour: its gradients and its shadows, as the CSS has them. They run in the page
// beside read-layer.mjs, which calls them, so they can't use anything from outside themselves.

/** @typedef {import("./read-layer.mjs").RawValue} RawValue */
/** @typedef {import("./read-layer.mjs").RawColour} RawColour */
/** A colour at its place along a gradient. @typedef {RawColour & { at: number }} RawStop */
/**
 * A gradient in a straight line. How far along it a point of the layer lies is across * x + down * y + start, with x and
 * y from 0 to 1. `mixed`: what the browser has between two of its colours, where Figma would mix them otherwise.
 * @typedef {{ across: number, down: number, start: number, stops: Record<string, RawStop>, mixed: RawStop[] }} RawGradient
 */
/** @typedef {{ x: RawValue, y: RawValue, blur: RawValue, spread: RawValue, colour: RawColour, inside?: boolean }} RawShadow */
/** @typedef {{ x: number, y: number, width: number, height: number }} Box */

/**
 * The gradients behind an element, by their place in its CSS, where the one on top comes first.
 * @param {CSSStyleDeclaration} s
 * @param {{ box: { width: number, height: number }, on: Box, words: boolean, quick?: boolean, rgb: (css: string) => string }} how
 *   `box`: the element; `on`: the layer they are for, from the element's corner; `words`: whether it is those the CSS
 *   cuts to the words that are wanted, or the others; `quick`: without what the browser mixes
 */
export function readGradients(s, { box, on, words, quick, rgb }) {
  /** @type {Record<string, RawGradient>} */
  const gradients = {};
  /** @type {string[]} */
  const notes = [];
  /** The items of a list: a comma in brackets is an item's own. @param {string} text */
  const split = (text) => {
    let deep = 0;
    const items = [""];
    for (const c of text) {
      deep += c === "(" ? 1 : c === ")" ? -1 : 0;
      if (c === "," && !deep) items.push("");
      else items[items.length - 1] += c;
    }
    return items.map((t) => t.trim());
  };
  const NUMBER = String.raw`-?[\d.]+(?:e-?\d+)?`;
  /** A length in pixels, a share being of `all`. What is neither can't be told here. @param {string} v @param {number} all */
  const px = (v, all) => (new RegExp(`^${NUMBER}%$`).test(v) ? (parseFloat(v) / 100) * all : new RegExp(`^${NUMBER}px$`).test(v) ? parseFloat(v) : NaN);
  /** A colour's red, green, blue and how much of it shows, each from 0 to 1. @param {string} c */
  const parts = (c) => {
    const [r, g, b, a = 1] = c.replace(/^color\(srgb |^rgba?\(|\)$/g, "").split(/[ ,/]+/).map((p) => parseFloat(p) || 0);
    const by = c.startsWith("color(") ? 1 : 255;
    return [r / by, g / by, b / by, a];
  };
  const round = (/** @type {number} */ v) => Math.round(v * 1e5) / 1e5 + 0;

  for (const [i, image] of split(s.backgroundImage).entries()) {
    const of = (/** @type {string} */ css) => {
      const list = split(s.getPropertyValue(css));
      return list[i % list.length];
    };
    if (image === "none" || (of("background-clip") === "text") !== words) continue;
    const inside = /^linear-gradient\((.*)\)$/s.exec(image)?.[1];
    if (inside === undefined) {
      notes.push(`It has a picture or a gradient behind it (${image.split("(")[0]}), which isn't drawn.`);
      continue;
    }

    // It is measured over what is inside the border, unless the CSS gives it a size and a place of its own.
    const border = (/** @type {string} */ side) => parseFloat(s.getPropertyValue(`border-${side}-width`)) || 0;
    const origin = of("background-origin");
    const edge = (/** @type {string} */ side) => (origin === "border-box" ? 0 : border(side) + (origin === "content-box" ? parseFloat(s.getPropertyValue(`padding-${side}`)) : 0));
    const room = { x: edge("left"), y: edge("top"), w: box.width - edge("left") - edge("right"), h: box.height - edge("top") - edge("bottom") };
    const [wide, tall = "auto"] = of("background-size").split(" ");
    const [w, h] = /** @type {const} */ ([[wide, room.w], [tall, room.h]]).map(([v, all]) => (/^(auto|cover|contain)$/.test(v) ? all : px(v, all)));
    const [x, y] = [room.x + px(of("background-position-x"), room.w - w), room.y + px(of("background-position-y"), room.h - h)];
    const covers = x <= border("left") + 0.5 && y <= border("top") + 0.5 && x + w >= box.width - border("right") - 0.5 && y + h >= box.height - border("bottom") - 0.5;
    if (!covers || !w || !h || of("background-attachment") === "fixed" || of("background-blend-mode") !== "normal") {
      notes.push("It has a gradient behind it that doesn't simply cover it once (background-size, background-position, background-attachment or background-blend-mode), which isn't drawn.");
      continue;
    }

    const items = split(inside);
    const how = /^(-?[\d.]|to |in )/.test(items[0]) ? String(items.shift()) : "";
    const [, turned, unit] = new RegExp(`(${NUMBER})(deg|grad|rad|turn)`).exec(how) ?? [];
    const to = turned ? "" : (/(?:^| )to ([a-z]+(?: (?:top|bottom|left|right))?)/.exec(how)?.[1] ?? "bottom");
    let [across, down] = [Number(to.includes("right")) - Number(to.includes("left")), Number(to.includes("bottom")) - Number(to.includes("top"))];
    // Towards a corner, its middle goes through the two others.
    if (across && down) [across, down] = [across / 2, down / 2];
    if (turned) {
      const angle = parseFloat(turned) * { deg: Math.PI / 180, grad: Math.PI / 200, rad: 1, turn: 2 * Math.PI }[/** @type {"deg"} */ (unit)];
      const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
      const length = Math.abs(w * sin) + Math.abs(h * cos);
      [across, down] = [(w * sin) / length, (h * cos) / length];
    }
    const length = 1 / Math.hypot(across / w, down / h);

    /** @type {{ key: string, css: string, c: string, at: number | undefined, says?: string }[]} */
    const stops = [];
    let odd = false;
    for (const [j, item] of items.entries()) {
      const [, css, from, until] = new RegExp(`^(.*?)(?:\\s*(${NUMBER}(?:%|px)))?(?:\\s+(${NUMBER}(?:%|px)))?$`, "s").exec(item) ?? [];
      if (!css) notes.push(`Its gradient turns from one colour to the next at a point of its own (${item}), which isn't drawn.`);
      else if (!CSS.supports("color", css)) odd = true;
      else {
        const c = rgb(css.replace(/currentcolor/gi, s.color));
        stops.push({ key: `s${j}`, css, c, at: from ? px(from, length) / length : undefined });
        if (until) stops.push({ key: `s${j}b`, css, c, at: px(until, length) / length });
      }
    }
    if (odd || !stops.length) {
      notes.push("It has a gradient behind it with a place for a colour that is worked out (calc), which isn't drawn.");
      continue;
    }
    // One with no place is as far from those beside it, and none comes before the last.
    stops[0].at ??= 0;
    stops[stops.length - 1].at ??= 1;
    let far = -Infinity;
    for (const stop of stops) if (stop.at !== undefined) stop.at = far = Math.max(far, stop.at);
    const places = stops.map((stop, k) => {
      if (stop.at !== undefined) return stop.at;
      let [before, after] = [k, k];
      while (stops[before].at === undefined) before--;
      while (stops[after].at === undefined) after++;
      const [a, b] = [Number(stops[before].at), Number(stops[after].at)];
      return a + ((b - a) * (k - before)) / (after - before);
    });

    // The browser mixes colours by how much of each shows, so one nobody sees has no colour of its own to give. Figma
    // mixes the colour and that apart: there it has the colour beside it, or both.
    const clear = (/** @type {number} */ k) => !stops[k] || !parts(stops[k].c)[3];
    const drawn = stops.flatMap((stop, k) => {
      const one = { ...stop, at: places[k] };
      const beside = clear(k) ? [k - 1, k + 1].filter((n) => !clear(n)) : [];
      if (!beside.length) return [one];
      return beside.map((n, m) => ({ ...one, key: m ? `${stop.key}c` : stop.key, c: rgb(`color(from ${stops[n].c} srgb r g b / 0)`), says: "nobody sees it, in the colour beside it" }));
    });

    /** @type {RawStop[]} */
    const mixed = [];
    const space = /\bin ([a-z\d-]+(?: [a-z]+ hue)?)/.exec(how)?.[1] ?? (stops.every(({ css }) => /^(rgba?\(|#|[a-z]+$)/i.test(css)) ? "srgb" : "oklab");
    const apart = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.max(Math.abs(a[3] - b[3]), ...[0, 1, 2].map((c) => Math.abs(a[c] * a[3] - b[c] * b[3])));
    for (const [k, q] of drawn.entries()) {
      const p = drawn[k - 1];
      if (quick || !p || q.at - p.at < 1e-3 || !(parts(p.c)[3] || parts(q.c)[3])) continue;
      const css = (/** @type {number} */ t) => rgb(`color-mix(in ${space}, ${q.css.replace(/currentcolor/gi, s.color)} ${t * 100}%, ${p.css.replace(/currentcolor/gi, s.color)})`);
      /** Halves what is between two places until Figma has it as the browser does. @param {number} from @param {number} until @param {number[]} a @param {number[]} b @param {number} deep */
      const halve = (from, until, a, b, deep) => {
        const off = [0.25, 0.5, 0.75].map((t) => apart(parts(css(from + (until - from) * t)), a.map((v, c) => v + (b[c] - v) * t)));
        if (deep > 4 || Math.max(...off) <= 4 / 255) return;
        const middle = (from + until) / 2;
        const c = css(middle);
        halve(from, middle, a, parts(c), deep + 1);
        mixed.push({ c, css: "", at: p.at + (q.at - p.at) * middle, says: `what the browser mixes between the two beside it (${space})` });
        halve(middle, until, parts(c), b, deep + 1);
      };
      halve(0, 1, parts(p.c), parts(q.c), 0);
    }

    // Figma takes places from 0 to 1 only: one that starts before its box, or ends after it, is made longer.
    const [first, last] = [Math.min(0, drawn[0].at), Math.max(1, drawn[drawn.length - 1].at)];
    const along = (/** @type {number} */ at) => round((at - first) / (last - first));
    const start = 0.5 - (across + down) / 2 + (across * (on.x - x)) / w + (down * (on.y - y)) / h;
    gradients[`g${i}`] = {
      across: round((across * on.width) / w / (last - first)),
      down: round((down * on.height) / h / (last - first)),
      start: along(start),
      stops: Object.fromEntries(drawn.map(({ key, c, at, says }) => [key, { c, css: "background-image", at: along(at), ...(says ? { says } : {}) }])),
      mixed: mixed.map((m) => ({ ...m, at: along(m.at) })),
    };
  }
  return { gradients, notes };
}

/**
 * An element's shadows, the one on top first.
 * @param {CSSStyleDeclaration} s
 */
export function readShadows(s) {
  return (s.boxShadow === "none" ? [] : s.boxShadow.split(/,(?![^(]*\))/)).flatMap((shadow) => {
    const text = shadow.trim();
    const [all, colour, x, y, blur, spread, inset] = /^([a-z-]+\([^)]*\))\s+(\S+) (\S+) (\S+) (\S+)( inset)?$/.exec(text) ?? [];
    return all ? [{ text, colour, x: parseFloat(x), y: parseFloat(y), blur: parseFloat(blur), spread: parseFloat(spread), inset: Boolean(inset) }] : [];
  });
}
