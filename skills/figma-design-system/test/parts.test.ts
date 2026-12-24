// A part map says what a part is made of, never how it looks: a size or a colour in one is refused.
import { expect, test } from "vitest";
import { checkMaps, looksOf, type PartMap } from "../scripts/parts.mjs";

const label = (): PartMap => ({
  key: "label",
  name: "Label",
  level: "Atoms",
  about: "A word, 12px from the next.",
  looks: { Theme: ["Light", "Dark"], Tone: ["Quiet", "Loud"] },
  story: "atoms-label--plain",
  root: ".label",
  props: [{ name: "Words", kind: "TEXT", default: "New" }],
  tree: { name: "label", kind: "frame", layers: [{ name: "words", kind: "text", prop: "Words", style: "Body" }] },
});

test("a good map has no problems, whatever its description says", () => {
  expect(checkMaps([label()])).toEqual([]);
});

test.each<[string, object]>([
  ["a size", { width: 12 }],
  ["a size in words", { gap: "12px" }],
  ["a colour", { fill: "#ff0000" }],
  ["a colour in words", { fill: "rgb(0 0 0)" }],
])("%s in a map is refused, with its place", (_, more) => {
  const map = label();
  Object.assign(map.tree.layers![0], more);
  expect(checkMaps([map])).toEqual([expect.stringMatching(/Label.*words.*(width|gap|fill)/)]);
});

test("a map with no Theme, or words with nothing to say at first, is refused", () => {
  expect(checkMaps([{ ...label(), looks: { Tone: ["Quiet"] } }])).toEqual([expect.stringMatching(/Label.*Theme/)]);
  expect(checkMaps([{ ...label(), props: [{ name: "Words", kind: "TEXT" }] }])).toEqual([expect.stringMatching(/Label.*Words/)]);
});

test("text with no style is refused: Figma's text styles are where its type is kept", () => {
  const map = label();
  delete map.tree.layers![0].style;
  expect(checkMaps([map])).toEqual([expect.stringMatching(/Label.*words.*text style/)]);
});

test("a map says only that a layer is in its row or over its middle: any other place is measured", () => {
  const placed = (place: string) => {
    const map = label();
    Object.assign(map.tree.layers![0], { place });
    return checkMaps([map]);
  };
  expect([placed("row"), placed("centred")]).toEqual([[], []]);
  for (const place of ["outside", "own"]) expect(placed(place)).toEqual([expect.stringMatching(/Label.*words.*place.*"row" or "centred".*measured/)]);
});

test("a key the plugin keeps for itself is refused before anything is measured", () => {
  expect(checkMaps([{ ...label(), key: "stamp" }])).toEqual([expect.stringMatching(/^Label's key.*stamp-part/)]);
  expect(checkMaps([{ ...label(), key: "forms/label" }])).toEqual([expect.stringMatching(/^Label's key.*forms-label/)]);
});

test("what a map leaves out, or calls by another name, is said by name", () => {
  expect(checkMaps([{ ...label(), looks: undefined, root: undefined } as unknown as PartMap])).toEqual(['Label\'s map has no "looks" or "root".']);
  expect(checkMaps([{ ...label(), state: { Loud: ["hover"] } } as PartMap])).toEqual([expect.stringMatching(/^Label's map has "state", which isn't part of one: .*"states"/)]);
  const map = label();
  Object.assign(map.tree.layers![0], { slot: "Body" });
  expect(checkMaps([map])).toEqual([expect.stringMatching(/^Label: words has "slot", which isn't part of a layer: .*"slots"/)]);
});

test("a level that isn't one, and a state none of its looks is called by, are refused: neither would show in Figma", () => {
  expect(checkMaps([{ ...label(), level: "Atom" } as unknown as PartMap])).toEqual(['Label\'s level is "Atom". It can be "Atoms", "Molecules" or "Organisms".']);
  expect(checkMaps([{ ...label(), states: { Hover: ["hover"], Loud: ["focus"] } }])).toEqual([expect.stringMatching(/^Label has the state "Hover", and no look called that/)]);
});

test("what works out a name for each look has to work for all of them, and says for which it doesn't", () => {
  expect(checkMaps([{ ...label(), story: (look) => `label--${look.Size.toLowerCase()}` }])).toEqual([expect.stringMatching(/^Label's story can't be worked out for Theme=Light, Tone=Quiet: Cannot read/)]);
  const map = label();
  map.tree.layers![0].style = (look) => (look.Theme === "Dark" ? look.Size.trim() : "Body");
  expect(checkMaps([map])).toEqual([expect.stringMatching(/^Label: words' style can't be worked out for Theme=Dark, Tone=Quiet: Cannot read/)]);
});

test("a copy of a part that has no map, or of the part it is in, is refused before anything is measured", () => {
  const holds = (of: string, key = "label") => {
    const map = { ...label(), key };
    map.tree.layers!.push({ name: "inside", kind: "copy", of });
    return map;
  };
  expect(checkMaps([holds("badge")])).toEqual(["Label: inside is a copy of badge, which has no map."]);
  expect(checkMaps([holds("label")])).toEqual(["Label can't be drawn: it is made of itself."]);
  expect(checkMaps([{ ...holds("two", "one"), name: "One" }, { ...holds("one", "two"), name: "Two" }])).toEqual(["One and Two can't be drawn: each is made of the other."]);
});

test("a part has a variant for each look, in order", () => {
  expect(looksOf(label())).toEqual([
    { Theme: "Light", Tone: "Quiet" },
    { Theme: "Light", Tone: "Loud" },
    { Theme: "Dark", Tone: "Quiet" },
    { Theme: "Dark", Tone: "Loud" },
  ]);
});
