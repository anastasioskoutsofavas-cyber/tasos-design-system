// What isn't one colour: gradients, shadows and smoothed corners, drawn as Figma has them, tied, and read back.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit, Layer, Rgba, Shadow } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const [INK, PAPER, SPACE] = ["Colour light/color/ink", "Colour light/color/paper", "Size and type/space/1"];
const RED: Rgba = { r: 0.8, g: 0, b: 0, a: 1 };
const tied = (tie: string, value: Rgba = { r: 0, g: 0, b: 0, a: 1 }) => ({ value, tie });
const plain = <T>(value: T, why = "its CSS") => ({ value, plain: why });
/** The kit with its first chip changed. */
const later = (change: (tree: Layer) => void, from = kit) => {
  const k = structuredClone(from);
  change(k.components.find((c) => c.key === "chip")!.variants[0].tree);
  return k;
};
const chip = (): Any => (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === "chip").children[0];
const id = async (key: string) => (await figma.variables.getLocalVariablesAsync()).find((v) => keyOf(v) === key)!.id;
const said = async (k: Kit) => (await plan(k)).map((c) => c.says.replace(/^Chip, [^:]*: /, ""));
const at = "Chip, Theme=Light, Fill=Step";
/** What Check says of the first chip's fill or shadow. */
const plains = async (k: Kit, field: string) => (await check(k)).plain.filter((p) => p.layer === at && p.field === field).map((p) => [p.value, p.reason]);
const wrong = async (k: Kit) => (await check(k)).unexplained.map((u) => [u.field, u.value, u.reason]);

const RUN = { across: 0.75, down: 0.25, start: 0.1, stops: [{ at: 0, ...tied(INK) }, { at: 0.4, ...plain(RED) }, { at: 1, ...tied(PAPER, { r: 1, g: 1, b: 1, a: 1 }) }] };
const run = later((t) => void (t.fills = [tied(PAPER), RUN]));

beforeEach(() => void ((globalThis as Any).figma = standIn().figma));

test("a gradient runs as the code's does, each of its colours tied by itself, and is found the same again", async () => {
  await draw(run);
  const [under, over] = chip().fills;
  expect([under.type, over.type, over.gradientStops.map((s: Any) => s.position)]).toEqual(["SOLID", "GRADIENT_LINEAR", [0, expect.closeTo(0.4), 1]]);
  expect(over.gradientTransform[0]).toEqual([0.75, 0.25, 0.1]);
  // The other row turns the same way, through the middle: a person can take hold of it.
  expect(over.gradientTransform[1]).toEqual([-0.25, 0.75, 0.25]);
  expect(over.gradientStops.map((s: Any) => s.boundVariables?.color?.id)).toEqual([await id(INK), undefined, await id(PAPER)]);
  expect(over.gradientStops[1].color).toMatchObject({ r: expect.closeTo(0.8), g: 0, b: 0, a: 1 });
  expect([await plan(run), await wrong(run)]).toEqual([[], []]);
});

test("Check counts a gradient's colours one by one, and the plain ones of one reason together", async () => {
  await draw(run);
  const before = (await check(run)).tied;
  expect(await plains(run, "fill")).toEqual([["#cc0000", "its CSS"]]);
  const all = later((t) => void (t.fills = [tied(PAPER), { ...RUN, stops: [{ at: 0, ...plain(RED) }, { at: 0.5, ...plain({ ...RED, a: 0.5 }) }, { at: 1, ...plain({ ...RED, r: 0 }, "mixed") }] }]));
  await draw(all);
  expect(await plains(all, "fill")).toEqual([["#cc0000 and #cc0000 at 50%", "its CSS"], ["#000000", "mixed"]]);
  expect((await check(all)).tied).toBe(before - 2);
});

test("a gradient changed by hand is said, whatever of it changed, and the code's put back", async () => {
  await draw(run);
  const hand = async (change: (paint: Any) => void) => {
    const fills = structuredClone(chip().fills);
    change(fills[1]);
    chip().fills = fills;
    const says = await said(run);
    await draw(run);
    expect(await said(run)).toEqual([]);
    return says;
  };
  const whole = "color/paper and a gradient from color/ink to #cc0000 to color/paper";
  expect(await hand((p) => void (p.gradientStops[1].color = { r: 0, g: 0, b: 1, a: 1 }))).toEqual([`fill was changed by hand from ${whole} to color/paper and a gradient from color/ink to #0000ff to color/paper`]);
  // The same colours, along another line or in other places, or less of them showing.
  expect(await hand((p) => void (p.gradientTransform[0] = [0, 1, 0]))).toEqual(["fill was changed by hand"]);
  expect(await hand((p) => void (p.gradientStops[1].position = 0.6))).toEqual(["fill was changed by hand"]);
  expect(await hand((p) => void (p.opacity = 0.5))).toEqual(["fill was changed by hand"]);
  expect(await hand((p) => void (p.type = "GRADIENT_RADIAL"))).toEqual([`fill was changed by hand from ${whole} to color/paper and a gradient radial`]);
});

test("a gradient the code changes is changed, and one it drops goes", async () => {
  await draw(run);
  const other = later((t) => void (t.fills = [tied(PAPER), { ...RUN, across: 0, down: 1, start: 0 }]));
  expect(await said(other)).toEqual(["fill changes"]);
  await draw(other);
  expect([chip().fills[1].gradientTransform[0], await plan(other)]).toEqual([[0, 1, 0], []]);
  expect(await said(kit)).toEqual([expect.stringMatching(/^fill goes from color\/paper and a gradient from .* to /)]);
  await draw(kit);
  expect([chip().fills.map((p: Any) => p.type), await plan(kit)]).toEqual([["SOLID"], []]);
});

test("words and a slot can have a gradient too", async () => {
  const k = structuredClone(kit);
  const words = k.components.find((c) => c.key === "chip")!.variants[0].tree.layers!.find((l) => l.kind === "text")!;
  words.fills = [RUN];
  const flat = (l: Layer): Layer[] => [l, ...(l.layers ?? []).flatMap(flat)];
  const slot = k.components.flatMap((c) => flat(c.variants[0].tree)).find((l) => l.kind === "slot")!;
  slot.fills = [RUN];
  await draw(k);
  const drawn = (figma.currentPage as Any).findAll((n: Any) => (n.type === "TEXT" || n.type === "SLOT") && n.fills[0]?.type === "GRADIENT_LINEAR");
  expect([...new Set(drawn.map((n: Any) => n.type))].sort()).toEqual(["SLOT", "TEXT"]);
  expect([await plan(k), await wrong(k)]).toEqual([[], []]);
});

const shadow = (more: Partial<Shadow> = {}): Shadow => ({ x: plain(0), y: plain(1), blur: plain(2), spread: plain(-1), colour: plain({ r: 0, g: 0, b: 0, a: 0.05 }), ...more });
const cast = later((t) => void (t.shadows = [shadow({ inside: true, blur: plain(0), spread: plain(0) }), shadow({ blur: { value: 4, tie: SPACE }, colour: tied(INK) }), shadow()]));

test("shadows lie as in the code, the first on top, and nothing of one shows through its layer", async () => {
  await draw(cast);
  const all = chip().effects;
  expect(all.map((e: Any) => e.type)).toEqual(["DROP_SHADOW", "DROP_SHADOW", "INNER_SHADOW"]);
  expect(all[0]).toMatchObject({ offset: { x: 0, y: 1 }, radius: 2, spread: -1, visible: true, blendMode: "NORMAL", showShadowBehindNode: false, color: { r: 0, g: 0, b: 0, a: expect.closeTo(0.05) } });
  expect([all[1].boundVariables.radius.id, all[1].boundVariables.color.id, all[1].showShadowBehindNode]).toEqual([await id(SPACE), await id(INK), false]);
  expect([await plan(cast), await wrong(cast)]).toEqual([[], []]);
});

test("Check tells a plain shadow whole, and of one that is partly tied what isn't", async () => {
  await draw(kit);
  const before = (await check(kit)).tied;
  await draw(cast);
  expect((await check(cast)).tied).toBe(before + 2);
  expect(await plains(cast, "shadow")).toEqual([["an inner shadow (0, 1, 0, 0, #000000 at 5%)", "its CSS"], ["0 and 1 and -1", "its CSS"], ["a shadow (0, 1, 2, -1, #000000 at 5%)", "its CSS"]]);
});

test("a shadow changed, hidden or added by hand is said, and the code's put back", async () => {
  await draw(cast);
  const hand = async (change: (effects: Any[]) => Any) => {
    const effects = structuredClone(chip().effects);
    chip().effects = change(effects) ?? effects;
    const says = await said(cast);
    await draw(cast);
    expect([await said(cast), chip().effects.length]).toEqual([[], 3]);
    return says;
  };
  const by = /^shadow was changed by hand/;
  expect(await hand((e) => void (e[0].offset = { x: 0, y: 9 }))).toEqual([expect.stringMatching(/^shadow was changed by hand from .*\(0, 1, 2, -1, .* to .*\(0, 9, 2, -1, /)]);
  for (const change of [(e: Any[]) => void (e[0].visible = false), (e: Any[]) => void (e[0].showShadowBehindNode = true), (e: Any[]) => e.slice(1), (e: Any[]) => [...e, { type: "LAYER_BLUR", radius: 4, visible: true }]]) {
    expect(await hand(change)).toEqual([expect.stringMatching(by)]);
  }
  // On a layer the code gives none.
  await draw(kit);
  chip().effects = [{ type: "LAYER_BLUR", blurType: "NORMAL", radius: 4, visible: true }];
  expect(await said(kit)).toEqual(["shadow was changed by hand from nothing to a layer blur"]);
  await draw(kit);
  expect(chip().effects).toEqual([]);
});

test("corners are smoothed as the code's are squarish, and a person's smoothing is said", async () => {
  const k = later((t) => void Object.assign(t.fields, { cornerRadius: plain(4.889, "squarish"), cornerSmoothing: plain(0.841, "corner-shape: squircle") }));
  await draw(k);
  expect([chip().cornerSmoothing, await plan(k), await plains(k, "corners' smoothing")]).toEqual([expect.closeTo(0.841), [], [["0.84", "corner-shape: squircle"]]]);
  await draw(kit);
  expect(chip().cornerSmoothing).toBe(0);
  chip().cornerSmoothing = 0.6;
  expect(await said(kit)).toEqual(["corners' smoothing was changed by hand from 0 to 0.6"]);
});
