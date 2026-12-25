// Icons and other drawings: each is imported from its svg once, tied to the code's colours, and made anew with the code's.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit, Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const switches = (k: Kit) => k.components.find((c) => c.key === "theme-switch")!.variants;
const iconOf = (tree: Layer) => tree.layers!.find((l) => l.kind === "shape")!;
/** The kit with another icon in its theme switch, filled as well as lined, shown at a size. */
const icon = (inside: string, size = 15) => {
  const k = structuredClone(kit);
  for (const { tree } of switches(k)) {
    const l = iconOf(tree);
    l.path = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${inside}</svg>`;
    for (const f of ["width", "height"]) l.fields[f] = { value: size, plain: `${f}: ${size}px` };
    l.fills = l.strokes;
  }
  return k;
};
/** The icon in the first look, and the pieces it is drawn with. */
const drawn = (): Any => (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === "theme-switch").children[0].findOne((n: Any) => keyOf(n).endsWith("/moon"));
const pieces = (): Any[] => drawn().findAll((n: Any) => n.type === "VECTOR");
const said = async (k: Kit) => (await plan(k)).map((c) => c.says).filter((s) => s.includes("Theme=Light, State=Rest"));
const unexplained = async (k: Kit) => (await check(k)).unexplained.map((u: Any) => `${u.layer}: ${u.field} ${u.value}`);
const RED = { type: "SOLID", color: { r: 1, g: 0, b: 0 } };
const PATH = '<path d="M4 4h16v16z"></path>';
const GROUPED = `<g clip-path="url(#round)"><path d="M0 0h9v9z"></path><g opacity="0.5">${PATH}</g></g><defs><clipPath id="round"><rect width="24" height="24" fill="white"></rect></clipPath></defs>`;

beforeEach(() => void ((globalThis as Any).figma = standIn().figma));

test("an icon in groups, with a mask, has the code's colour on each piece that shows, and is found again", async () => {
  await draw(icon(GROUPED));
  const [mask, ...shown] = pieces();
  expect(shown.map((v) => [v.name, v.fills.length, v.strokes.length, v.strokeWeight])).toEqual([["drawing 1", 1, 1, 1.25], ["drawing 2", 1, 1, 1.25]]);
  expect(shown.every((v) => v.fills[0].boundVariables.color.id === v.strokes[0].boundVariables.color.id)).toBe(true);
  // What only masks the rest is no part of what shows.
  expect([mask.name, mask.fills[0].boundVariables, mask.strokes]).toEqual(["Vector", {}, []]);
  expect([await plan(icon(GROUPED)), await unexplained(icon(GROUPED))]).toEqual([[], []]);
  shown[1].fills = [RED];
  expect(await said(icon(GROUPED))).toEqual([expect.stringMatching(/^Theme switch, Theme=Light, State=Rest, moon: fill was changed by hand from .* to #ff0000$/)]);
});

test("an icon that is another size in the code is drawn at that size, and its frame with it", async () => {
  await draw(icon(PATH, 16));
  await draw(icon(PATH, 24));
  expect([drawn().width, ...pieces().map((v) => v.width)]).toEqual([24, 24]);
});

test("so is one that has no size but its svg's", async () => {
  const own = (size: number) => {
    const k = icon(PATH, size);
    for (const { tree } of switches(k)) for (const f of ["width", "height"]) delete iconOf(tree).fields[f];
    return k;
  };
  await draw(own(16));
  await draw(own(24));
  expect([drawn().width, drawn().height, ...pieces().map((v) => v.width)]).toEqual([24, 24, 24]);
});

test("an icon whose svg draws nothing, such as one kept elsewhere in the page, isn't said to be changed by hand", async () => {
  const k = icon('<use href="#moon"></use>');
  await draw(k);
  expect([pieces(), await plan(k), await unexplained(k)]).toEqual([[], [], []]);
});

test("pieces a person takes out of an icon are said to be gone, and come back", async () => {
  const two = icon(`${PATH}<path d="M0 0h4v4z"></path>`);
  await draw(two);
  pieces()[1].remove();
  expect(await said(two)).toEqual(["Theme switch, Theme=Light, State=Rest, moon: drawing was changed by hand"]);
  await draw(two);
  expect([pieces().length, await plan(two)]).toEqual([2, []]);
});

test("what a person adds to an icon stays as they made it, on top, when the code's drawing changes too", async () => {
  await draw(kit);
  const dot = (figma as Any).createRectangle();
  Object.assign(dot, { name: "My dot", fills: [RED] });
  drawn().appendChild(dot);
  expect([await plan(kit), await unexplained(kit)]).toEqual([[], ["Theme switch, Theme=Light, State=Rest, moon, My dot: layer there"]]);
  await draw(icon(PATH));
  expect([drawn().children.map((n: Any) => n.name), dot.fills[0].color, keyOf(dot)]).toEqual([["drawing", "My dot"], RED.color, ""]);
});

test("a piece of an icon that a person doubled is theirs, under or over the code's", async () => {
  await draw(icon(PATH));
  const [ours] = pieces();
  const twin = ours.clone();
  drawn().insertChild(0, twin);
  twin.fills = [RED];
  expect(await said(icon(PATH))).toEqual([]);
  ours.fills = [RED];
  await draw(icon(PATH));
  expect([twin, ours].map((v) => v.fills[0].color.r)).toEqual([1, expect.not.closeTo(1)]);
});

test("a drawing too long for one of Figma's notes is drawn, and known again", async () => {
  const long = (n: number) => icon(`<path d="M0 0${"h1v1".repeat(30_000)}h${n}z"></path>`);
  await draw(long(1));
  expect(await plan(long(1))).toEqual([]);
  expect(await said(long(2))).toEqual(["Theme switch, Theme=Light, State=Rest, moon: drawing is new"]);
});

test("a part that is itself a drawing is one, not a row of its pieces", async () => {
  const k = icon(`${PATH}<path d="M0 0h4v4z"></path>`);
  for (const v of switches(k)) v.tree = { ...iconOf(v.tree), name: "Theme switch" };
  await draw(k);
  const [look] = (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === "theme-switch").children;
  expect([look.layoutMode, look.width, look.height, look.children.map((n: Any) => [n.name, n.fills.length])]).toEqual(["NONE", 15, 15, [["drawing 1", 1], ["drawing 2", 1]]]);
  expect([await plan(k), await unexplained(k)]).toEqual([[], []]);
});
