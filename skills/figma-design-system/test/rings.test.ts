// Shadows that are lines in disguise: what each comes to in Figma, with no browser.
import { expect, test } from "vitest";
import { coloursOf, type Value } from "../scripts/kit-format.mjs";
import type { Measured } from "../scripts/measure.mjs";
import { cornerAt, withLines, type Flat } from "../scripts/rings.mjs";

const grey = (n: number, a = 1) => ({ r: n, g: n, b: n, a });
const css = "box-shadow: var(--shadow)";
/** A flat shadow: how far it reaches, and its colour. */
const flat = (spread: number, colour = grey(0), more: Partial<Flat> = {}): Flat => ({ spread: { value: spread, plain: css }, colour: { value: colour, plain: css }, text: `${spread}px`, ...more });
const box = (more: Partial<Measured> = {}): Measured => ({ fields: {}, fills: [], strokes: [], notes: [], ...more });
const lined = (width: number): Partial<Measured> => ({ fields: { strokeWeight: { value: width, plain: "border: 1px" } }, strokes: [{ value: grey(0.5), plain: "border: 1px" }] });
const values = (fields: Record<string, Value<unknown>>) => Object.fromEntries(Object.entries(fields).map(([f, v]) => [f, v.value]));
const rings = (m: Measured) => (m.rings ?? []).map((r) => ({ ...values(r.fields), colour: r.strokes[0].value }));

test("a shadow like a border is the box's own line, outside it, tied as a border would be", () => {
  const m = withLines(box({ fields: { cornerRadius: { value: 8, tie: "Size and type/radius" } } }), [{ ...flat(1), spread: { value: 1, tie: "Size and type/line" }, colour: { value: grey(0.9), tie: "Colour light/edge" } }]);
  expect(m.fields.strokeWeight).toEqual({ value: 1, tie: "Size and type/line" });
  expect(m.fields.strokeAlign).toEqual({ value: "OUTSIDE", plain: expect.stringContaining("shadow") });
  expect(m.strokes).toEqual([{ value: grey(0.9), tie: "Colour light/edge" }]);
  // Its corners are the box's own: Figma makes a line outside as much rounder as a browser does a shadow.
  expect(m.fields.cornerRadius).toEqual({ value: 8, tie: "Size and type/radius" });
  expect(m.rings).toBeUndefined();
});

test("a ring with a gap: the gap is a line of its own colour, and the ring starts where it ends", () => {
  const m = withLines(box({ fields: { cornerRadius: { value: 8, tie: "Size and type/radius" } } }), [flat(2, grey(1)), flat(4, grey(0.2))]);
  expect([m.fields.strokeWeight.value, m.fields.strokeAlign.value, m.strokes[0].value]).toEqual([2, "OUTSIDE", grey(1)]);
  expect(rings(m)).toEqual([{ strokeWeight: 2, offset: 2, cornerRadius: 12, colour: grey(0.2) }]);
  expect(m.rings![0].fields.cornerRadius.plain).toMatch(/radius/);
});

test("what an opaque shadow hides isn't drawn; one that can be seen through hides nothing", () => {
  expect(rings(withLines(box(), [flat(4), flat(2), flat(4)]))).toEqual([]);
  const through = withLines(box(), [flat(1, grey(0, 0.1)), flat(3, grey(1)), flat(5)]);
  // Lowest first, as Figma stacks them.
  expect(rings(through)).toEqual([{ strokeWeight: 2, offset: 3, colour: grey(0) }, { strokeWeight: 3, offset: 0, colour: grey(1) }]);
  expect(through.fields.strokeWeight.value).toBe(1);
});

test("a box with a border keeps it as its own line, and each ring is a layer", () => {
  const m = withLines(box(lined(1)), [flat(3)]);
  expect([m.fields.strokeWeight.value, m.fields.strokeAlign, m.strokes[0].value]).toEqual([1, undefined, grey(0.5)]);
  expect(rings(m)).toEqual([{ strokeWeight: 3, offset: 0, colour: grey(0) }]);
});

test("an inner shadow like a border is a line inside the box, or inside its border", () => {
  const own = withLines(box(), [flat(2, grey(0.3), { inset: true })]);
  expect([own.fields.strokeWeight.value, own.fields.strokeAlign.value, own.rings]).toEqual([2, "INSIDE", undefined]);
  const more = lined(1);
  const inner = withLines(box({ ...more, fields: { ...more.fields, cornerRadius: { value: 8, plain: "8px" } } }), [flat(2, grey(0.3), { inset: true }), flat(3, grey(0.6), { inset: true })]);
  expect(rings(inner)).toEqual([{ strokeWeight: 1, offset: -4, cornerRadius: 5, colour: grey(0.6) }, { strokeWeight: 2, offset: -3, cornerRadius: 7, colour: grey(0.3) }]);
  const uneven = withLines(box({ fields: { strokeBottomWeight: { value: 1, plain: "border-bottom" } }, strokes: [{ value: grey(0), plain: "border-bottom" }] }), [flat(2, grey(0), { inset: true })]);
  expect([uneven.rings, uneven.notes]).toEqual([undefined, [expect.stringMatching(/shadow, which isn't drawn \(2px\)/)]]);
});

test("a part in a line of text has its ring as a layer: its box in Figma is as tall as the line", () => {
  const m = withLines(box({ over: 2.5 }), [flat(2)]);
  expect([m.strokes, m.fields.strokeWeight]).toEqual([[], undefined]);
  expect(rings(m)).toEqual([{ strokeWeight: 2, offset: 0, colour: grey(0) }]);
});

test("an inner shadow that covers the box is a tint: the first in the CSS lies on top, as the last fill does in Figma", () => {
  const paper = { value: grey(1), plain: "background" };
  const m = withLines(box({ fills: [paper] }), [flat(999, grey(0, 0.05), { inset: true, covers: true }), flat(999, grey(0, 0.2), { inset: true, covers: true })]);
  expect(coloursOf(m).map((f) => f.value)).toEqual([grey(1), grey(0, 0.2), grey(0, 0.05)]);
  expect([m.strokes, m.fields.strokeWeight]).toEqual([[], undefined]);
});

test("a shadow's corner: rounder by what it reaches, less so round a small corner, square round a square one", () => {
  expect([cornerAt(8, 2), cornerAt(0, 4), cornerAt(9999, 4), cornerAt(8, -3), cornerAt(2, -3)]).toEqual([10, 0, 9999, 5, 0]);
  // CSS: a corner of 2 round a shadow of 4 grows by 4 × (1 + (2/4 − 1)³).
  expect(cornerAt(2, 4)).toBeCloseTo(5.5, 5);
  const each = withLines(box({ ...lined(1), fields: { ...lined(1).fields, topLeftRadius: { value: 4, plain: "4px" }, topRightRadius: { value: 0, plain: "0" } } }), [flat(2)]);
  expect(rings(each)[0]).toMatchObject({ topLeftRadius: 6, topRightRadius: 0 });
});
