// A kit that would draw something wrong is refused, with a sentence that names what is wrong.
import { describe, expect, test } from "vitest";
import { checkKit, type Kit, type Layer } from "../scripts/kit-format.mjs";
import { smallKit } from "./small-kit.js";

/** The problems of the small kit after one change. */
function spoiled(change: (kit: Kit) => void, project?: string) {
  const kit = smallKit();
  change(kit);
  return checkKit(kit, project);
}

const frame = (kit: Kit, part = 0, variant = 0) => kit.components[part].variants[variant].tree;

describe("a good kit", () => {
  test("has no problems, and its prompt, ~ %, is words", () => {
    expect(checkKit(smallKit())).toEqual([]);
    expect(checkKit(smallKit(), "small")).toEqual([]);
  });
});

describe("a kit is refused", () => {
  test.each([
    ["when it isn't one", null],
    ["when it is a list", []],
    ["when it is empty", {}],
  ])("%s", (_, kit) => {
    expect(checkKit(kit)).toHaveLength(1);
  });

  test("when it is a format this plugin doesn't know", () => {
    expect(spoiled((k) => Object.assign(k, { format: 1 }))).toEqual([expect.stringContaining("format 1")]);
    expect(spoiled((k) => Object.assign(k, { format: 3 }))).toEqual([expect.stringContaining("format 3")]);
  });

  test("when the paper its parts are shown on isn't one of its colours", () => {
    expect(spoiled((k) => void (k.ground.paper = "color/paper"))).toEqual([expect.stringMatching(/paper.*color\/paper/)]);
    expect(spoiled((k) => void (k.ground.dark = { paper: "color/brand", ink: "color/snow" }))).toEqual([expect.stringMatching(/paper.*color\/snow/)]);
  });

  test("when a token is offered where Figma doesn't take its kind", () => {
    expect(spoiled((k) => void (k.variables[3].scopes = ["STROKE_FLOAT"]))).toEqual([expect.stringMatching(/^Size and type\/prompt.*STROKE_FLOAT.*words.*TEXT_CONTENT/)]);
    expect(spoiled((k) => void (k.variables[2].scopes = ["GAP", "Everywhere"]))).toEqual([expect.stringMatching(/^Size and type\/space\/2.*Everywhere.*number/)]);
    expect(spoiled((k) => void (k.variables[2].scopes = ["ALL_SCOPES"]))).toEqual([]);
    expect(spoiled((k) => void (k.variables[2].scopes = ["COLOR_OPACITY", "OPACITY"]))).toEqual([]);
  });

  test.each<[string, number, string[], RegExp]>([
    ["everywhere, and in one place too", 2, ["ALL_SCOPES", "GAP"], /^Size and type\/space\/2 .*ALL_SCOPES and GAP.*ALL_SCOPES alone/],
    ["in every fill, and in one of them too", 0, ["ALL_FILLS", "TEXT_FILL"], /^Colour light\/color\/brand .*ALL_FILLS and TEXT_FILL.*ALL_FILLS alone/],
    ["in one place twice", 2, ["GAP", "GAP"], /^Size and type\/space\/2 .*GAP and GAP.*GAP alone/],
  ])("when a token is offered %s: Figma refuses them together", (_, i, scopes, says) => {
    expect(spoiled((k) => void (k.variables[i].scopes = scopes))).toEqual([expect.stringMatching(says)]);
  });

  test("when it has no text style: the names on the page are written in one", () => {
    const said = spoiled((k) => {
      k.textStyles = [];
      k.components = [];
      k.examples = [];
    });
    expect(said).toEqual([expect.stringMatching(/no text style.*part with words/i)]);
  });

  test("when it is another project's", () => {
    expect(spoiled(() => {}, "other")).toEqual([expect.stringMatching(/small.*other/)]);
  });

  test.each(["20px", "50%", "2ch", "1.5rem", "240ms", "calc(1px + 2px)", "var(--ink)"])("when a value is still the web's: %s", (value) => {
    const said = spoiled((k) => Object.assign(k.variables[3], { value }));
    expect(said).toEqual([expect.stringContaining(value)]);
    expect(said[0]).toContain("prompt");
  });

  test("when a layer's value is still the web's", () => {
    expect(spoiled((k) => void (frame(k).fields.itemSpacing = { value: "3px", plain: "x" }))).toEqual([expect.stringMatching(/Label.*3px/)]);
  });

  test("when a copy fills a slot, or sets words, that its part doesn't have, or holds something that isn't in the kit", () => {
    const filled = (slots: Layer["slots"], more: Partial<Layer> = {}) => spoiled((k) => void (k.examples[0].tree = { name: "card", kind: "copy", fields: {}, of: "card", look: { Theme: "Light" }, slots, ...more }));
    const label = (of = "label"): Layer => ({ name: "one", kind: "copy", fields: {}, of, look: { Theme: "Light" }, set: { Words: "One" } });
    expect(filled({ Content: [label()] })).toEqual([]);
    expect(filled({ Middle: [label()] })).toEqual([expect.stringMatching(/card.*Middle/)]);
    expect(filled({ Content: [label("gone")] })).toEqual([expect.stringMatching(/one.*gone/)]);
    expect(filled({ Content: [label(), label()] })).toEqual([expect.stringMatching(/one.*twice/)]);
    expect(filled({}, { set: { Title: "One" } })).toEqual([expect.stringMatching(/card.*Title/)]);
  });

  test("when a copy fills a slot of its part's that the look it copies doesn't have", () => {
    const without = (l: Layer): Layer => (l.layers ? { ...l, layers: l.layers.filter((x) => x.kind !== "slot").map(without) } : l);
    const said = spoiled((k) => {
      const [light] = k.components.find((c) => c.key === "card")!.variants;
      light.tree = without(light.tree);
      k.examples[0].tree = { name: "card", kind: "copy", fields: {}, of: "card", look: light.look, slots: { Content: [] } };
    });
    expect(said).toEqual([expect.stringMatching(/card fills Content.*Theme=Light/)]);
  });

  test("when a part has a slot inside a slot, however deep, or one that no property reaches: Figma has no such slot to fill", () => {
    const slot = (more: Partial<Layer> = {}): Layer => ({ name: "inner", kind: "slot", prop: "Inner", fields: {}, fills: [], layers: [], ...more });
    const box = (...layers: Layer[]): Layer => ({ name: "box", kind: "frame", fields: {}, fills: [], layers });
    const panel = (...holds: Layer[]) =>
      spoiled((k) => {
        const card = k.components.find((c) => c.key === "card")!;
        const props = [{ name: "Inner", kind: "SLOT" as const }, { name: "Outer", kind: "SLOT" as const }];
        k.components.push({ ...card, key: "panel", name: "Panel", props, variants: card.variants.map((v) => ({ ...v, tree: { ...box(...holds), name: "panel" } })) });
        // What fills it is told nothing: the part is what is wrong.
        k.examples[0].tree = { name: "panel", kind: "copy", fields: {}, of: "panel", look: card.variants[0].look, slots: { Inner: [] } };
      });
    const shell = (...layers: Layer[]): Layer => ({ name: "shell", kind: "copy", fields: {}, of: "card", look: { Theme: "Light" }, slots: { Content: layers } });
    const inCopy = /^Panel: inner is a slot inside shell's slot Content.*plain box.*into Content.*Inner.*shell a "frame"/;
    expect([panel(slot()), panel(box(slot()))]).toEqual([[], []]);
    expect(panel(shell(slot()))).toEqual([expect.stringMatching(inCopy)]);
    expect(panel(box(shell(box(slot()))))).toEqual([expect.stringMatching(inCopy)]);
    expect(panel(slot({ name: "outer", prop: "Outer", layers: [box(slot())] }))).toEqual([expect.stringMatching(/^Panel: inner is a slot inside the slot Outer.*"frame"/)]);
    expect(panel(slot(), slot({ name: "more", prop: undefined }))).toEqual([expect.stringMatching(/^Panel: more is a slot and names no property.*prop/)]);
  });

  test("when a part is made, through a slot of a copy, of itself", () => {
    expect(spoiled((k) => void (k.components[0].variants[0].tree.layers = [{ name: "card", kind: "copy", fields: {}, of: "card", look: { Theme: "Light" }, slots: { Content: [{ name: "me", kind: "copy", fields: {}, of: "label", look: { Theme: "Light" } }] } }]))).not.toEqual([]);
  });

  test("when words that come from a property are underlined on their own: Figma would underline every look", () => {
    const words = (l: Layer): Layer => (l.prop ? l : l.layers!.map(words)[0]);
    expect(spoiled((k) => void (words(frame(k)).fields.textDecoration = { value: "UNDERLINE", plain: "x" }))).toEqual([expect.stringMatching(/Label.*text style/)]);
  });

  test("when a number isn't one", () => {
    expect(spoiled((k) => void (k.variables[2].value = NaN))).toEqual([expect.stringContaining("space/2")]);
    expect(spoiled((k) => void (k.variables[2].value = "8"))).toEqual([expect.stringContaining("space/2")]);
  });

  test.each<[string, (k: Kit) => void]>([
    ["a tie", (k) => void (frame(k).fields.paddingLeft = { value: 8, tie: "gone" })],
    ["a fill's tie", (k) => void (frame(k).fills = [{ value: { r: 0, g: 0, b: 0, a: 1 }, tie: "gone" }])],
    ["a link", (k) => void (k.variables[0].value = { link: "gone" })],
    ["a copy", (k) => void (frame(k, 1).layers![0].of = "gone")],
    ["an offer", (k) => void (k.components[1].props[0].offers = ["gone"])],
    ["a text style", (k) => void (frame(k).layers![0].style = "gone")],
    ["a property", (k) => void (frame(k).layers![0].prop = "gone")],
    ["an example's part", (k) => void (k.examples[0].tree.of = "gone")],
  ])("when %s names something that isn't there", (_, change) => {
    expect(spoiled(change)).toEqual([expect.stringContaining("gone")]);
  });

  test("when a copy asks for a look its part doesn't have", () => {
    expect(spoiled((k) => void (frame(k, 1).layers![0].look = { Theme: "Dusk" }))).toEqual([expect.stringMatching(/Card.*Label.*Dusk/)]);
  });

  test("when a part is made of itself", () => {
    const said = spoiled((k) => void frame(k).layers!.push({ name: "card", kind: "copy", fields: {}, of: "card", look: { Theme: "Light" } }));
    expect(said).toEqual([expect.stringMatching(/Label.*Card|Card.*Label/)]);
  });

  test("when two things have one key", () => {
    expect(spoiled((k) => void k.variables.push({ ...k.variables[2] }))).toEqual([expect.stringContaining("space/2")]);
    expect(spoiled((k) => void k.components.push({ ...k.components[1] }))).toEqual([expect.stringContaining("card")]);
  });

  test.each(["stamp", "section", "example", "examples", "foundations", "", "form/button"])("when a part's key is a word the plugin keeps for itself, or can't be one: %j", (key) => {
    const said = spoiled((k) => {
      Object.assign(k.components[1], { key });
      k.examples = [];
    });
    expect(said).toEqual([expect.stringMatching(/^Card's key.*another/)]);
  });

  test("when a line that lies outside its part doesn't say how wide it is, or how far", () => {
    const ring = (fields: Layer["fields"]) => spoiled((k) => void frame(k).layers!.push({ name: "ring", kind: "frame", place: "outside", fields }));
    const [line, x, y] = [2, 1, 1].map((value) => ({ value, plain: "x" }));
    expect(ring({ strokeWeight: line, insetX: x, insetY: y })).toEqual([]);
    expect(ring({ insetX: x, insetY: y })).toEqual([expect.stringMatching(/Label.*ring.*strokeWeight/)]);
    expect(ring({ strokeWeight: line })).toEqual([expect.stringMatching(/Label.*ring.*insetX and insetY/)]);
  });

  test("when a layer with a place of its own doesn't say how far it is from a side or the middle, or fills the row it isn't in", () => {
    const placed = (place: Layer["place"], ...names: string[]) => spoiled((k) => void frame(k).layers!.push({ name: "mark", kind: "frame", place, fields: Object.fromEntries(names.map((n) => [n, { value: n.startsWith("layout") ? "FILL" : 1, plain: "x" }])) }));
    expect([placed("own", "right", "middleY"), placed("own", "left", "right", "top")]).toEqual([[], []]);
    expect(placed("own", "right")).toEqual([expect.stringMatching(/Label.*mark.*from the top or the bottom/)]);
    expect(placed("own", "middleY")).toEqual([expect.stringMatching(/Label.*mark.*from the left or the right/)]);
    expect(placed("own", "right", "top", "layoutSizingHorizontal")).toEqual([expect.stringMatching(/Label.*mark fills its row/)]);
    expect(placed("centred", "layoutSizingHorizontal")).toEqual([expect.stringMatching(/Label.*mark fills its row/)]);
    expect(placed("row", "layoutSizingHorizontal")).toEqual([]);
  });

  test("when a colour is in one theme only", () => {
    const said = spoiled((k) => void k.variables.push({ ...k.variables[0], key: "Colour light/color/lost", name: "color/lost" }));
    expect(said).toEqual([expect.stringMatching(/color\/lost.*Colour dark/)]);
  });

  test("when a look is given twice", () => {
    expect(spoiled((k) => void k.components[0].variants.push({ ...k.components[0].variants[0] }))).toEqual([expect.stringMatching(/Label.*Light/)]);
  });

  test("when its looks don't all give the same properties: Figma can't read such a part", () => {
    const said = spoiled((k) => void k.components[0].variants.push({ ...k.components[0].variants[0], look: { Theme: "Light", Size: "Big" } }));
    expect(said).toEqual([expect.stringMatching(/^Label.*Theme=Light, Size=Big.*Theme=Light/)]);
    const turned = spoiled((k) => {
      const [first, ...others] = k.components[0].variants;
      k.components[0].variants = [{ ...first, look: { ...first.look, Size: "Big" } }, ...others.map((v) => ({ ...v, look: { Size: "Big", ...v.look } }))];
    });
    expect(turned.filter((s) => /properties/.test(s))).toEqual([]);
  });

  test("when a value is neither tied nor explained", () => {
    expect(spoiled((k) => void (frame(k).fields.itemSpacing = { value: 3 } as never))).toEqual([expect.stringMatching(/Label.*itemSpacing/)]);
  });
});
