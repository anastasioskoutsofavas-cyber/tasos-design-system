// Layers that the code takes out of their row: each stands where the browser has it, in its part and in every copy.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit, Layer, Value } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const drawn = (key: string): Any => (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === key);
beforeEach(() => void ((globalThis as Any).figma = standIn().figma));

const WHY = "Figma can't tie a layer's place";
const at = (sides: Record<string, number | string>): Layer["fields"] => Object.fromEntries(Object.entries(sides).map(([k, value]): [string, Value<number | string>] => [k, { value, plain: `${k} is ${value}. ${WHY}` }]));
const red = { value: { r: 1, g: 0, b: 0, a: 1 }, plain: "red" };
const block = (name: string, sides: Record<string, number>): Layer => ({ name, kind: "frame", place: "own", fields: at(sides), fills: [red] });
/** The kit with these in the first look of its Chip, after its words. */
const withIn = (...layers: Layer[]) => {
  const k = structuredClone(kit);
  k.components.find((c) => c.key === "chip")!.variants[0].tree.layers!.push(...layers);
  return k;
};
const box = (n: Any) => [n.x, n.y, n.width, n.height].map((v) => Math.round(v * 100) / 100);
const chip = () => drawn("chip").children[0];
const inside = (n: Any) => Object.fromEntries(n.children.slice(1).map((c: Any) => [c.name, box(c)]));

const all = [
  block("corner", { right: -2, top: -3, width: 8, height: 8 }),
  block("line", { left: 1, right: 2, bottom: 1, height: 2 }),
  block("dot", { middleX: 0, middleY: 4, width: 6, height: 6 }),
  block("start", { left: 5, top: 7, width: 4, height: 4 }),
  block("over", { left: 0, right: 0, top: 0, bottom: 0 }),
];
const stand = ([w, h]: number[]) => ({ corner: [w - 6, -3, 8, 8], line: [1, h - 3, w - 3, 2], dot: [w / 2 - 3, h / 2 + 1, 6, 6], start: [5, 7, 4, 4], over: [0, 0, w, h] });
const near = (n: Any) => {
  const want: Record<string, number[]> = stand([n.width, n.height]);
  const is = inside(n);
  expect(Object.keys(is)).toEqual(Object.keys(want));
  for (const [name, b] of Object.entries(want)) b.forEach((v, i) => expect(is[name][i], `${name} ${i}`).toBeCloseTo(v, 1));
};

test("each stands as far from the sides it keeps to as the code has it, and takes no room", async () => {
  await draw(kit);
  const size = box(chip()).slice(2);
  await draw(withIn(...all));
  expect(box(chip()).slice(2)).toEqual(size);
  near(chip());
  expect(chip().children.slice(1).map((n: Any) => [n.layoutPositioning, `${n.constraints.horizontal} ${n.constraints.vertical}`])).toEqual([["ABSOLUTE", "MAX MIN"], ["ABSOLUTE", "STRETCH MAX"], ["ABSOLUTE", "CENTER CENTER"], ["ABSOLUTE", "MIN MIN"], ["ABSOLUTE", "STRETCH STRETCH"]]);
  expect(await plan(withIn(...all))).toEqual([]);
});

test("they keep to their sides in a copy with longer words", async () => {
  await draw(withIn(...all));
  const copy = chip().createInstance();
  const words = Object.keys(copy.componentProperties).find((k) => k.startsWith("Words"))!;
  const { width } = copy;
  copy.setProperties({ [words]: "Words that are a good deal longer" });
  expect(copy.width).toBeGreaterThan(width + 50);
  near(copy);
});

test("one that holds words is as big as they are, and one kept to both sides as wide as they leave it", async () => {
  const words = (name: string): Layer => ({ name, kind: "text", fields: {}, words: "New", style: "style/Chip", fills: [red] });
  const badge: Layer = { name: "badge", kind: "frame", place: "own", fields: at({ right: 3, top: 2, paddingLeft: 4, paddingRight: 4 }), layers: [words("new")] };
  const strip: Layer = { name: "strip", kind: "frame", place: "own", fields: at({ left: 2, right: 2, bottom: 0, paddingTop: 1 }), layers: [words("new")] };
  await draw(withIn(badge, strip));
  const [w, h] = box(chip()).slice(2);
  const [b, s] = chip().children.slice(1);
  expect([b.layoutSizingHorizontal, b.layoutSizingVertical, s.layoutSizingHorizontal, s.layoutSizingVertical]).toEqual(["HUG", "HUG", "FIXED", "HUG"]);
  expect(b.width).toBeCloseTo(b.children[0].width + 8, 1);
  expect(box(b).slice(0, 2)).toEqual([Math.round((w - 3 - b.width) * 100) / 100, 2]);
  expect(s.height).toBeCloseTo(s.children[0].height + 1, 1);
  expect([s.x, s.width, s.y + s.height].map((n) => Math.round(n * 10) / 10)).toEqual([2, Math.round((w - 4) * 10) / 10, Math.round(h * 10) / 10]);
  expect(await plan(withIn(badge, strip))).toEqual([]);
});

test("a copy, words and a drawing can have a place of their own as well", async () => {
  const lights: Layer = { name: "lights", kind: "copy", of: "lights", look: { Theme: "Light" }, place: "own", fields: at({ right: 4, bottom: 5 }) };
  const words: Layer = { name: "note", kind: "text", place: "own", words: "New", style: "style/Chip", fills: [red], fields: at({ middleX: 0, top: -9 }) };
  const moon: Layer = { ...structuredClone(kit.components.find((c) => c.key === "theme-switch")!.variants[0].tree.layers![0]), place: "own" };
  Object.assign(moon.fields, at({ left: 3, middleY: 0 }));
  await draw(withIn(lights, words, moon));
  const [w, h] = box(chip()).slice(2);
  const [l, n, m] = chip().children.slice(1);
  expect([l.type, n.type, m.type]).toEqual(["INSTANCE", "TEXT", "FRAME"]);
  expect([l.x + l.width, l.y + l.height, n.x + n.width / 2, n.y, m.x, m.y + m.height / 2].map((v) => Math.round(v * 10) / 10)).toEqual([w - 4, h - 5, w / 2, -9, 3, h / 2].map((v) => Math.round(v * 10) / 10));
  expect(await plan(withIn(lights, words, moon))).toEqual([]);
});

test("Check gives the code's reason for its place, and one moved by hand is put back", async () => {
  const k = withIn(...all);
  await draw(k);
  const label = "Chip, Theme=Light, Fill=Step";
  const found = await check(k);
  expect(found.unexplained).toEqual([]);
  expect(found.plain).toContainEqual({ layer: `${label}, corner`, field: "distance from the right", value: "-2", reason: `right is -2. ${WHY}` });
  expect(found.plain).toContainEqual({ layer: `${label}, dot`, field: "distance from the middle, down", value: "4", reason: `middleY is 4. ${WHY}` });
  const corner = chip().children[1];
  corner.x -= 10;
  expect(await plan(k)).toEqual([{ key: "chip/Theme=Light, Fill=Step/corner", what: "by hand", says: `${label}, corner: distance from the right was changed by hand from -2 to 8` }]);
  await draw(k);
  near(chip());
});

test("one the code puts back in its row is in it again, and so is one a person took out", async () => {
  const layer = (place?: Layer["place"]): Layer => ({ name: "mark", kind: "frame", ...(place ? { place } : {}), fields: at({ width: 10, height: 6, ...(place ? { right: 0, top: 0 } : {}) }), fills: [red] });
  await draw(withIn(layer()));
  const [wide] = box(chip()).slice(2);
  await draw(withIn(layer("own")));
  expect(chip().width).toBeLessThan(wide - 9);
  await draw(withIn(layer()));
  expect([chip().children[1].layoutPositioning, box(chip())[2]]).toEqual(["AUTO", wide]);
  chip().children[1].layoutPositioning = "ABSOLUTE";
  expect(await plan(withIn(layer()))).toEqual([expect.objectContaining({ what: "by hand", says: expect.stringMatching(/mark: .*by hand/) })]);
  await draw(withIn(layer()));
  expect(box(chip())[2]).toBe(wide);
});

test("one kept far from both sides stands there after one Draw, though its part is small until it has its words", async () => {
  const k = structuredClone(kit);
  k.components.find((c) => c.key === "chip")!.variants[0].tree.layers!.unshift(block("shade", { left: 70, right: 70, bottom: 0, height: 2 }));
  await draw(k);
  const [shade] = chip().children;
  expect([shade.x, Math.round((chip().width - shade.x - shade.width) * 100) / 100]).toEqual([70, 70]);
  expect(await plan(k)).toEqual([]);
});

test("a ring inside its part stands as far in after one Draw, though its part is empty when it comes, and goes no deeper than the middle", async () => {
  const inset = (n: number): Kit => {
    const k = structuredClone(kit);
    const ring: Layer = { name: "ring", kind: "frame", place: "outside", fields: { strokeWeight: { value: 1, plain: "box-shadow" }, ...at({ insetX: n, insetY: n }) }, strokes: [red] };
    k.components.find((c) => c.key === "chip")!.variants[0].tree.layers!.unshift(ring);
    return k;
  };
  const inside = () => {
    const [ring] = chip().children;
    return [ring.x, ring.y, chip().width - ring.x - ring.width, chip().height - ring.y - ring.height].map((v) => Math.round(v * 100) / 100);
  };
  // As far in as the ring's outer edge: its line lies outside its layer.
  await draw(inset(-6));
  expect(inside()).toEqual([5, 5, 5, 5]);
  expect(await plan(inset(-6))).toEqual([]);
  await draw(inset(-200));
  const [x, y] = [chip().width / 2 - 1, chip().height / 2 - 1].map((v) => Math.round(v * 100) / 100);
  expect(inside()).toEqual([x, y, x, y]);
  expect(await plan(inset(-200))).toEqual([]);
});
