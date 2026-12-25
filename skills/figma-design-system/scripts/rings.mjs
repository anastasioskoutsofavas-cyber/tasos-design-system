// A shadow that is neither soft nor moved is a line in disguise: many a design system writes its borders and its
// keyboard's ring so, since a shadow takes no room. Here each becomes what it looks like: its box's own line, a ring
// round the box or inside it, or a tint over it all.

/** @typedef {import("./measure.mjs").Measured} Measured */
/** @typedef {import("./kit-format.mjs").Rgba} Rgba */
/** @template T @typedef {import("./kit-format.mjs").Value<T>} Value */
/**
 * A flat shadow. The browser lists them with the one on top first. `inset`: it lies inside the box; `covers`: over all of it.
 * @typedef {{ spread: Value<number | string>, colour: Value<Rgba>, text: string, inset?: boolean, covers?: boolean }} Flat
 */
/**
 * A line that is a layer of its own. `offset`: how far from the box's edge it starts, less than nothing inside the box;
 * `half`: half the box's width and height, for one that would go deeper than its middle, where the browser stops.
 * @typedef {{ fields: Record<string, Value<number | string>>, strokes: Value<Rgba>[], half?: number[] }} Ring
 */

const CORNERS = ["cornerRadius", "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"];
const round = (/** @type {number} */ n) => Math.round(n * 100) / 100;
const told = (/** @type {Value<unknown>} */ v) => (v.tie ? v.tie.replace("Size and type/", "") : v.plain);

/**
 * The corner a browser gives a shadow that reaches `out` past a box with this corner. A small corner grows by less than
 * the shadow reaches, so that a square box has a square shadow.
 * @param {number} corner @param {number} out
 */
export function cornerAt(corner, out) {
  if (corner >= 9999) return corner;
  return Math.max(0, corner >= out ? corner + out : corner + out * (1 + (corner / out - 1) ** 3));
}

/**
 * A layer with its flat shadows drawn. The one on top is the box's own line when it has no border; what shows of each
 * other is a ring, the lowest first. In a line of text all are rings: a box in Figma is as tall as its line, and they aren't.
 * @param {Measured} m @param {Flat[]} flats
 * @returns {Measured}
 */
export function withLines(m, flats) {
  const made = { ...m, fields: { ...m.fields }, fills: [...m.fills], strokes: m.strokes, notes: [...m.notes] };
  /** @type {Ring[]} */
  const rings = [];
  const border = m.strokes.length ? m.fields.strokeWeight?.value : 0;
  let own = !m.strokes.length && !m.over;
  for (const inset of [false, true]) {
    // How far those in front hide it.
    let hidden = 0;
    for (const { spread, colour, text } of flats.filter((f) => !f.covers && Boolean(f.inset) === inset)) {
      const [from, to] = [hidden, Number(spread.value)];
      if (to <= from) continue;
      if (colour.value.a >= 1) hidden = to;
      if (inset && border === undefined) {
        made.notes.push(`It has a shadow, which isn't drawn (${text}).`);
        continue;
      }
      if (own) {
        own = false;
        made.strokes = [colour];
        made.fields.strokeWeight = spread;
        made.fields.strokeAlign = { value: inset ? "INSIDE" : "OUTSIDE", plain: "the code draws it as a shadow, which takes no room" };
        continue;
      }
      const edge = Number(border);
      const out = inset ? -edge - from : to;
      const corners = CORNERS.flatMap((f) => {
        const corner = m.fields[f];
        if (!corner) return [];
        const value = round(cornerAt(Number(corner.value), out));
        return [[f, value === corner.value ? corner : { value, plain: `the box's corner (${told(corner)}), as the browser rounds a shadow` }]];
      });
      rings.unshift({
        fields: {
          strokeWeight: from ? { value: round(to - from), plain: `what shows of it past the shadow in front (${told(spread)})` } : spread,
          offset: { value: inset ? round(-edge - to) : from, plain: inset ? `it lies inside the box${edge ? "'s border" : ""}` : from ? "it starts where the shadow in front ends" : "it starts at the box's edge" },
          ...Object.fromEntries(corners),
          ...(m.fields.cornerSmoothing ? { cornerSmoothing: m.fields.cornerSmoothing } : {}),
        },
        strokes: [colour],
      });
    }
  }
  // A tint over the box: the last fill lies on top in Figma, the first shadow in a browser.
  made.fills.push(...flats.filter((f) => f.covers).map((f) => f.colour).reverse());
  return rings.length ? { ...made, rings } : made;
}
