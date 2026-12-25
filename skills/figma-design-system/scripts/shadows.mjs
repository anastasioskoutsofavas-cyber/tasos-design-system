// A soft or moved shadow, so that Figma casts it as a browser does. Figma casts one from all that is painted, the line
// round a box too, and from nothing when nothing is; it starts one inside a box at its outer edge, border and all; and it
// shows how far one spreads only on a box that hides what runs over its edge.

/** @typedef {import("./measure.mjs").Measured} Measured */
/** @typedef {import("./kit-format.mjs").Shadow} Shadow */

const told = (/** @type {import("./kit-format.mjs").Value<unknown>} */ v) => (v.tie ? v.tie.replace("Size and type/", "") : v.plain);

/**
 * A layer with its shadows.
 * @param {Measured} m @param {Shadow[]} shadows the one on top first
 * @param {boolean} spills whether something it holds shows past its edge
 * @returns {Measured}
 */
export function withShadows(m, shadows, spills) {
  if (!shadows.length) return m;
  const made = { ...m, fields: { ...m.fields }, fills: [...m.fills], notes: [...m.notes] };
  const { strokeWeight, strokeAlign, overflow } = m.fields;
  const line = m.strokes.length ? Number(strokeWeight?.value ?? 0) : 0;
  const by = { outside: strokeAlign?.value === "OUTSIDE" ? -line : 0, inside: strokeAlign ? 0 : line };
  made.shadows = shadows.map((s) => {
    const more = s.inside ? by.inside : by.outside;
    const why = s.inside ? "from within its border" : "less the line round it, which Figma casts too";
    return more ? { ...s, spread: { value: Number(s.spread.value) + more, plain: `${told(s.spread)}, ${why}` } } : s;
  });

  const spread = made.shadows.filter((s) => s.spread.value);
  const rings = [...(m.rings ?? []), ...(m.ring ? [m.ring] : [])].some(({ fields }) => Number(fields.offset.value) + Number(fields.strokeWeight.value) > 0);
  if (spread.length && !overflow) {
    const off = [...new Set(spread.map((s) => `${Math.abs(s.spread.value)}px ${s.spread.value < 0 ? "further" : "less far"}`))];
    if (spills || rings) made.notes.push(`${spread.length > 1 ? "Its shadows reach" : "Its shadow reaches"} ${off.join(" and ")} than in the browser: Figma shows how far one spreads only on a box that hides what runs over its edge, and something of this one does.`);
    else made.fields.overflow = { value: "HIDDEN", plain: "nothing runs over its edge, and Figma shows how far a shadow spreads only on a box that hides what does" };
  }
  if (!made.fills.some((f) => "stops" in f || f.value.a > 0)) made.fills = [{ value: { r: 1, g: 1, b: 1, a: 0.01 }, plain: "nobody sees it, and Figma casts a shadow only from what is painted" }];
  return made;
}
