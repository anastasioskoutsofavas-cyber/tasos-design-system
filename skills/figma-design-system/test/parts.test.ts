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

test("a part has a variant for each look, in order", () => {
  expect(looksOf(label())).toEqual([
    { Theme: "Light", Tone: "Quiet" },
    { Theme: "Light", Tone: "Loud" },
    { Theme: "Dark", Tone: "Quiet" },
    { Theme: "Dark", Tone: "Loud" },
  ]);
});
