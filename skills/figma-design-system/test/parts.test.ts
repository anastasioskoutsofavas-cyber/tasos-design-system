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

test("a part is a box, or a drawing: one that is only words, a copy or a slot is told what to do", () => {
  const only = (tree: object) => checkMaps([{ ...label(), props: [], tree: { name: "label", ...tree } as PartMap["tree"] }]).filter((p) => p.includes("only"));
  expect(only({ kind: "shape" })).toEqual([]);
  expect(only({ kind: "text", style: "Body" })).toEqual(['Label is only words (kind "text"). Make it a "frame" with that as its layer.']);
  expect([...only({ kind: "copy", of: "label" }), ...only({ kind: "slot" })]).toEqual([expect.stringMatching(/only a copy/), expect.stringMatching(/only a slot/)]);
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

test("a state is one a browser can be told to show, by its name alone: any other would be measured as it is at rest", () => {
  const said = (...states: string[]) => checkMaps([{ ...label(), states: { Loud: states } }]);
  expect(said("hover", "focus-visible", "disabled")).toEqual([]);
  expect(said(":hover")).toEqual([expect.stringMatching(/^Label's Loud has the state ":hover".*Write "hover"/)]);
  for (const state of ["hovered", "focusVisible", "first-child"]) expect(said(state)).toEqual([expect.stringMatching(new RegExp(`^Label's Loud has the state "${state}".*"focus-visible"`))]);
});

test("a kind that isn't one is refused, a layer's or a property's: Figma would get an empty box, or no property", () => {
  const kind = (kind?: string) => {
    const map = label();
    Object.assign(map.tree.layers![0], { kind });
    return checkMaps([map]);
  };
  for (const wrong of ["TEXT", "instance", "svg", undefined]) expect(kind(wrong)).toEqual([expect.stringMatching(/^Label: words.*"frame", "text", "shape", "copy" or "slot"/)]);
  expect(checkMaps([{ ...label(), props: [{ name: "Words", kind: "text", default: "New" }] } as unknown as PartMap])).toEqual([expect.stringMatching(/^Label's Words.*"TEXT" or "SLOT"/)]);
});

test("a property has a name of its own and a layer that is what it is: words, or a slot", () => {
  const more = (name: string) => ({ ...label(), props: [...label().props, { name, kind: "TEXT", default: "Old" } as const] });
  expect(checkMaps([more("Words")])).toEqual([expect.stringMatching(/^Label has two properties called "Words"/)]);
  expect(checkMaps([more("Tone")])).toContainEqual(expect.stringMatching(/^Label has a property and a look called "Tone"/));
  expect(checkMaps([more("Hint")])).toEqual([expect.stringMatching(/^Label's Hint reaches no layer/)]);
  const map = label();
  map.tree.layers!.push({ name: "body", kind: "slot", prop: "Words" });
  expect(checkMaps([map])).toEqual([expect.stringMatching(/^Label: body is a slot, and its property Words is words/)]);
});

test("a slot is never inside another, a copy's or the part's own, and names its property: said before anything is measured", () => {
  const panel = (...layers: object[]) => {
    const props = [{ name: "Body", kind: "SLOT" as const }];
    const shell = { ...label(), key: "shell", name: "Shell", props, tree: { name: "shell", kind: "frame", layers: [{ name: "body", kind: "slot", prop: "Body" }] } } as PartMap;
    return checkMaps([shell, { ...label(), name: "Panel", key: "panel", props: [{ name: "Inside", kind: "SLOT" }], tree: { name: "panel", kind: "frame", layers } } as PartMap]);
  };
  const slot = { name: "inside", kind: "slot", prop: "Inside" };
  expect(panel(slot)).toEqual([]);
  expect(panel({ name: "shell", kind: "copy", of: "shell", slots: { Body: [slot] } })).toEqual([expect.stringMatching(/^Panel: inside is a slot inside shell's slot Body.*"frame"/)]);
  expect(panel(slot, { name: "other", kind: "slot", at: ".other" })).toEqual([expect.stringMatching(/^Panel: other is a slot and names no property.*prop/)]);
});

test("a look's name holds no comma and no equals sign: those part the looks in the name Figma gives a variant", () => {
  for (const name of ["Loud, clear", "Loud=2"]) {
    const says = [expect.stringMatching(new RegExp(`^Label's look "${name}".*comma`))];
    expect(checkMaps([{ ...label(), looks: { ...label().looks, Tone: ["Quiet", name] } }])).toEqual(says);
    expect(checkMaps([{ ...label(), looks: { ...label().looks, [name]: ["Off", "On"] } }])).toEqual(says);
  }
});

test("two parts with one key are told as that, not as a part made of itself", () => {
  const badge = { ...label(), name: "Badge" };
  badge.tree.layers!.push({ name: "inside", kind: "copy", of: "label" });
  expect(checkMaps([label(), badge])).toEqual([expect.stringMatching(/^Label and Badge have one key, "label"/)]);
});

test.each<[string, (map: PartMap) => object, RegExp]>([
  ["one value in place of a look's list", (m) => ({ looks: { ...m.looks, Tone: "Quiet" } }), /^Label's look Tone.*list/],
  ["properties by their names, not in a list", () => ({ props: { Words: { kind: "TEXT", default: "New" } } }), /^Label's "props".*list/],
  ["a layer with no name", (m) => ({ tree: { ...m.tree, layers: [{ kind: "text", prop: "Words", style: "Body" }] } }), /^Label: a layer in label has no name/],
  ["one layer in place of a list", (m) => ({ tree: { ...m.tree, layers: m.tree.layers![0] } }), /^Label: label's "layers".*list/],
  ["a copy's look that is one for all", (m) => ({ tree: { ...m.tree, layers: [...m.tree.layers!, { name: "inside", kind: "copy", of: "dot", look: { Theme: "Light" } }] } }), /^Label: inside's look.*\(\{ Theme \}\) =>/],
])("%s is told in words, not by what broke on it", (_, more, says) => {
  const dot: PartMap = { ...label(), key: "dot", name: "Dot" };
  const map = label();
  expect(checkMaps([dot, { ...map, ...more(map) } as PartMap])).toEqual([expect.stringMatching(says)]);
});
