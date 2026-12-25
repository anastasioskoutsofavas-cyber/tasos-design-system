// The stand-in against Figma itself: each of these was asked of Figma's desktop app on 24 December 2026, and this is
// what it answered. The other tests are only as good as the stand-in, so a difference is put right here first.
import { beforeEach, expect, test } from "vitest";
import { standIn } from "./figma.ts";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
beforeEach(() => void Object.assign(globalThis, { figma: standIn({ fonts: ["Inter Regular"] }).figma }));

const make = (type: "Frame" | "Component" | "Rectangle" | "Text"): Any => (figma as Any)[`create${type}`]();
const box = (n: Any) => [n.x, n.y, n.width, n.height];
/** A row or a column that is as big as what it holds. */
const row = (n: Any, mode = "HORIZONTAL", padding = 0) => {
  n.layoutMode = mode;
  n.layoutSizingHorizontal = n.layoutSizingVertical = "HUG";
  for (const side of ["Left", "Right", "Top", "Bottom"]) n[`padding${side}`] = padding;
  return n;
};
const block = (parent: Any, width: number, height: number) => {
  const n = make("Rectangle");
  n.resize(width, height);
  parent.appendChild(n);
  return n;
};
/** A part with words that a property sets: a copy of it can say something else. */
const worded = async (n: Any, words: string) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const text = make("Text");
  text.characters = words;
  n.appendChild(text);
  const prop = n.addComponentProperty("Words", "TEXT", words);
  text.componentPropertyReferences = { characters: prop };
  return { text, says: (copy: Any, other: string) => copy.setProperties({ [prop]: other }) };
};

test("what each new thing starts with", () => {
  const part = row(make("Component"));
  const slot = part.createSlot();
  const set = figma.combineAsVariants([make("Component"), make("Component")], figma.currentPage) as Any;
  const [white, grey, black] = [1, 217 / 255, 0].map((v) => ({ r: Math.fround(v), g: Math.fround(v), b: Math.fround(v) }));
  const says = (n: Any) => [n.fills.map((p: Any) => [p.color, p.visible]), n.clipsContent, n.strokeAlign, n.strokesIncludedInLayout, n.cornerRadius];
  expect(says(make("Frame"))).toEqual([[[white, true]], true, "INSIDE", false, 0]);
  expect(says(make("Component"))).toEqual([[[white, false]], false, "INSIDE", false, 0]);
  expect(says(slot)).toEqual([[[white, true]], true, "INSIDE", false, 0]);
  expect(says(set)).toEqual([[], true, "INSIDE", false, 5]);
  expect(make("Rectangle").fills).toMatchObject([{ color: grey, visible: true }]);
  expect([make("Text").fills[0].color, make("Text").strokeAlign]).toEqual([black, "OUTSIDE"]);
  expect([slot.width, slot.height, slot.layoutMode, slot.layoutSizingHorizontal, slot.layoutSizingVertical]).toEqual([100, 100, "NONE", "FIXED", "FIXED"]);
});

test.each<[string, boolean, number[], number[]]>([
  ["INSIDE", true, [70, 45], [0, 0, 70, 45]],
  ["INSIDE", false, [62, 37], [0, 0, 62, 37]],
  ["OUTSIDE", true, [62, 37], [-4, -4, 70, 45]],
  ["OUTSIDE", false, [62, 37], [-4, -4, 70, 45]],
  ["CENTER", true, [62, 37], [-2, -2, 66, 41]],
  ["CENTER", false, [62, 37], [-2, -2, 66, 41]],
])("a line 4 wide, %s, counted in its layout: %s", (strokeAlign, strokesIncludedInLayout, size, seen) => {
  const f = row(make("Frame"), "HORIZONTAL", 10);
  block(f, 42, 17);
  Object.assign(f, { strokes: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }], strokeWeight: 4, strokeAlign, strokesIncludedInLayout });
  expect([f.width, f.height]).toEqual(size);
  const { x, y, width, height } = f.absoluteRenderBounds;
  expect([x, y, width, height]).toEqual(seen);
});

test("a layer out of the row keeps its distance from what it is pinned to, in a part and in its copies", async () => {
  const c = row(make("Component"), "HORIZONTAL", 12);
  const { text, says } = await worded(c, "Label");
  const pin = (name: string, horizontal: string, vertical: string, x: number, y: number, w: number, h: number) => {
    const n = make("Frame");
    n.name = name;
    c.appendChild(n);
    Object.assign(n, { layoutPositioning: "ABSOLUTE", constraints: { horizontal, vertical } });
    n.resize(w, h);
    Object.assign(n, { x, y });
  };
  const [w, h] = [c.width, c.height];
  pin("right-top", "MAX", "MIN", w - 14, 4, 10, 10);
  pin("left-bottom", "MIN", "MAX", 4, h - 14, 10, 10);
  pin("ring", "STRETCH", "STRETCH", -3, -3, w + 6, h + 6);
  pin("middle", "CENTER", "CENTER", (w - 10) / 2, (h - 10) / 2, 10, 10);
  pin("line", "STRETCH", "MAX", 0, h - 2, w, 2);
  const near = (n: Any, [W, H]: number[]) => {
    const places: Record<string, number[]> = { "right-top": [W - 14, 4, 10, 10], "left-bottom": [4, H - 14, 10, 10], ring: [-3, -3, W + 6, H + 6], middle: [(W - 10) / 2, (H - 10) / 2, 10, 10], line: [0, H - 2, W, 2] };
    for (const k of n.children.slice(1)) box(k).forEach((v, i) => expect(v, `${k.name} ${i}`).toBeCloseTo(places[k.name][i], 3));
  };
  near(c, [w, h]);
  const copy = c.createInstance();
  near(copy, [w, h]);
  says(copy, "A much longer label");
  expect(copy.width).toBeGreaterThan(w + 50);
  near(copy, [copy.width, h]);
  text.characters = "Longer label too";
  expect(c.width).toBeGreaterThan(w + 50);
  near(c, [c.width, h]);
});

test("pinned to the right and as wide as its words, it grows to the left", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const c = make("Component");
  c.layoutMode = "HORIZONTAL";
  c.resize(200, 40);
  const b = row(make("Frame"));
  const text = make("Text");
  text.characters = "New";
  b.appendChild(text);
  c.appendChild(b);
  Object.assign(b, { layoutPositioning: "ABSOLUTE", constraints: { horizontal: "MAX", vertical: "MIN" } });
  Object.assign(b, { x: 200 - b.width - 5, y: 5 });
  text.characters = "Brand new";
  expect(b.x + b.width).toBeCloseTo(195, 3);
  const [inCopy] = c.createInstance().children;
  expect(inCopy.x + inCopy.width).toBeCloseTo(195, 3);
});

test.each(["HORIZONTAL", "VERTICAL"])("a layer may fill across a %s layout that is as big as what it holds, which stays so", (mode) => {
  const c = row(make("Component"), mode);
  const [big, small] = [block(c, 98, 34), block(c, 8, 8)];
  const [across, along] = mode === "HORIZONTAL" ? ["layoutSizingVertical", "height"] : ["layoutSizingHorizontal", "width"];
  small[across] = "FILL";
  expect([c[across], small[across], small[along]]).toEqual(["HUG", "FILL", big[along]]);
  expect(c.createInstance().children[1][along]).toBe(big[along]);
});

test("a box that is as big as what it holds keeps the size it had once it holds nothing: 100 by 100 at first", () => {
  const outer = row(make("Frame"));
  const inner = row(make("Frame"));
  outer.appendChild(inner);
  expect(box(inner)).toEqual([0, 0, 100, 100]);
  const held = block(inner, 30, 17);
  expect([inner.width, inner.height, outer.width]).toEqual([30, 17, 30]);
  held.remove();
  expect([inner.width, inner.height, outer.width]).toEqual([30, 17, 30]);
  inner.resize(16, 16);
  expect([inner.layoutSizingHorizontal, inner.layoutSizingVertical]).toEqual(["FIXED", "FIXED"]);
});

test("a slot fills a column of its own width, empty or not", () => {
  const c = row(make("Component"), "VERTICAL");
  c.resize(200, 50);
  c.layoutSizingVertical = "HUG";
  const slot = c.createSlot();
  slot.layoutSizingHorizontal = "FILL";
  expect([slot.width, slot.height]).toEqual([200, 100]);
  slot.layoutMode = "VERTICAL";
  slot.layoutSizingHorizontal = "FILL";
  slot.layoutSizingVertical = "HUG";
  expect([slot.width, slot.height]).toEqual([200, 100]);
  block(slot, 31, 17);
  expect([slot.width, slot.height]).toEqual([200, 17]);
  const [copy] = c.createInstance().children;
  expect([copy.width, copy.height]).toEqual([200, 17]);
});

test("a text style holds an underline's thickness and distance: its texts have them, in copies and with new words", async () => {
  const of = (t: Any) => [t.textDecoration, t.textDecorationThickness, t.textDecorationOffset];
  const alone = make("Text");
  await figma.loadFontAsync(alone.fontName);
  expect(of(alone)).toEqual(["NONE", null, null]);
  expect(() => (alone.textDecorationThickness = { unit: "PIXELS", value: 2 })).toThrow("in set_textDecorationThickness: Cannot set text decoration thickness on a non-underlined text range");
  alone.textDecoration = "UNDERLINE";
  expect(of(alone)).toEqual(["UNDERLINE", { unit: "AUTO" }, { unit: "AUTO" }]);

  const style = figma.createTextStyle() as Any;
  style.textDecoration = "UNDERLINE";
  style.textDecorationThickness = { unit: "PIXELS", value: 3 };
  const three = ["UNDERLINE", { unit: "PIXELS", value: 3 }, { unit: "AUTO" }];
  const part = make("Component");
  const { text, says } = await worded(part, "Words");
  await text.setTextStyleIdAsync(style.id);
  const copy = part.createInstance();
  says(copy, "Other words");
  expect([of(text), of(copy.children[0])]).toEqual([three, three]);
  // What a text has of its own is lost where its words are others.
  text.textDecorationThickness = { unit: "PIXELS", value: 2 };
  text.textDecorationOffset = { unit: "PIXELS", value: 4 };
  const other = part.createInstance();
  says(other, "Other words");
  expect([of(text), of(other.children[0])]).toEqual([["UNDERLINE", { unit: "PIXELS", value: 2 }, { unit: "PIXELS", value: 4 }], three]);
});

// The second round of questions, 24 December 2026, evening.
test("a number in a variable is a percentage where it is tied to how see-through a layer is", () => {
  const c = figma.variables.createVariableCollection("Numbers") as Any;
  const seen = (n: number) => {
    const v = figma.variables.createVariable(`n ${String(n).replace(".", ",")}`, c, "FLOAT");
    v.setValueForMode(c.modes[0].modeId, n);
    const r = make("Rectangle");
    r.setBoundVariable("opacity", v);
    const tied = r.opacity;
    r.setBoundVariable("opacity", null);
    return [tied, r.opacity].map((o) => Math.round(o * 1000) / 1000);
  };
  expect([seen(0.5), seen(50), seen(100)]).toEqual([[0.005, 0.005], [0.5, 0.5], [1, 1]]);
});

test("a line at 0% takes its room, a hidden one takes none", () => {
  const f = row(make("Frame"), "HORIZONTAL", 10);
  block(f, 42, 17);
  Object.assign(f, { strokeWeight: 4, strokeAlign: "INSIDE", strokesIncludedInLayout: true });
  const line = (more: object) => {
    f.strokes = [{ type: "SOLID", color: { r: 1, g: 0, b: 0 }, ...more }];
    return [f.width, f.height];
  };
  expect([line({}), line({ opacity: 0 }), line({ visible: false })]).toEqual([[70, 45], [70, 45], [62, 37]]);
});

/** A set of two looks with words from one property, and a slot if asked. */
const twoLooks = async (slots = false) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const looks = ["Theme=Light, Fill=One", "Theme=Dark, Fill=One"].map((name) => {
    const c = row(make("Component"), "HORIZONTAL", 4);
    c.name = name;
    const text = make("Text");
    text.characters = "Old";
    c.appendChild(text);
    if (slots) c.createSlot();
    return c;
  });
  const set = figma.combineAsVariants(looks, figma.currentPage) as Any;
  set.name = "Set";
  const words = set.addComponentProperty("Words", "TEXT", "Old");
  for (const c of looks) c.children[0].componentPropertyReferences = { characters: words };
  return { set, looks, words };
};

test("a property deleted takes the copies' own words with it", async () => {
  const { set, looks, words } = await twoLooks();
  const copy = looks[1].createInstance();
  copy.setProperties({ [words]: "Own" });
  expect(copy.children[0].characters).toBe("Own");
  set.deleteComponentProperty(words);
  const text = looks[1].children[0];
  expect([copy.children[0].characters, text.characters, text.componentPropertyReferences]).toEqual(["Old", "Old", {}]);
  const again = set.addComponentProperty("Words", "TEXT", "Old");
  for (const c of looks) c.children[0].componentPropertyReferences = { characters: again };
  expect(copy.children[0].characters).toBe("Old");
  copy.setProperties({ [again]: "Own again" });
  expect(copy.children[0].characters).toBe("Own again");
});

test("a look deleted stays with its copies: they keep their words, what their slots hold and their size, and a new look takes their words over", async () => {
  const { set, looks, words } = await twoLooks(true);
  const copy = looks[1].createInstance();
  copy.setProperties({ [words]: "Own" });
  const own = make("Rectangle");
  own.name = "Mine";
  copy.children[1].appendChild(own);
  const before = [copy.children[0].characters, copy.children[1].children.map((n: Any) => n.name), copy.width];
  looks[1].remove();
  const main = await copy.getMainComponentAsync();
  expect([main.name, main.removed, main.parent]).toEqual(["Set/Dark/One", false, null]);
  expect([copy.children[0].characters, copy.children[1].children.map((n: Any) => n.name), copy.width]).toEqual(before);
  const fresh = row(make("Component"), "HORIZONTAL", 4);
  fresh.name = "Theme=Dark, Fill=One";
  set.appendChild(fresh);
  const text = make("Text");
  text.characters = "Old";
  fresh.appendChild(text);
  text.componentPropertyReferences = { characters: words };
  copy.swapComponent(fresh);
  expect([copy.children[0].characters, copy.children.length]).toEqual(["Own", 1]);
});

test.each(["Mine", "Theme=Light"])("nothing can be read of a part with a look called %s, nor of its copies", async (name) => {
  const { set, looks } = await twoLooks();
  const copy = looks[0].createInstance();
  looks[1].name = name;
  expect(() => set.componentPropertyDefinitions).toThrow(/existing errors/);
  expect(() => copy.componentProperties).toThrow(/existing errors/);
  looks[1].name = "Theme=Dark, Fill=One";
  expect(Object.keys(set.componentPropertyDefinitions).map((k) => k.split("#")[0])).toEqual(["Words", "Theme", "Fill"]);
});

test("a slot whose property is deleted stays a slot, with what it holds and no property", async () => {
  const { set, looks } = await twoLooks();
  const [slot, second] = looks.map((c) => c.createSlot());
  const names = () => Object.keys(set.componentPropertyDefinitions).map((k) => k.split("#")[0]).filter((k) => k.startsWith("Slot"));
  expect(names()).toEqual(["Slot", "Slot 2"]);
  const { slotContentId } = slot.componentPropertyReferences;
  second.componentPropertyReferences = { slotContentId };
  expect(second.name).toBe("Slot");
  slot.appendChild(make("Rectangle"));
  set.deleteComponentProperty(slotContentId);
  expect([slot.type, slot.componentPropertyReferences, slot.children.length, names()]).toEqual(["SLOT", {}, 1, ["Slot 2"]]);
});

test("slots of one name in parts that are made looks of one are one property from then on", async () => {
  const { set, looks } = await twoLooks(true);
  const keys = Object.keys(set.componentPropertyDefinitions).filter((k) => k.startsWith("Slot"));
  expect([keys.length, looks.map((c) => c.children[1].componentPropertyReferences.slotContentId)]).toEqual([1, [keys[0], keys[0]]]);
});

test("a text shows its style's numbers, those a variable gives it too", async () => {
  const c = figma.variables.createVariableCollection("Numbers") as Any;
  const style = figma.createTextStyle() as Any;
  const text = make("Text");
  await figma.loadFontAsync(text.fontName);
  text.characters = "Words";
  await text.setTextStyleIdAsync(style.id);
  for (const [f, n] of [["lineHeight", 30], ["letterSpacing", 2], ["fontSize", 18]] as const) {
    const v = figma.variables.createVariable(f, c, "FLOAT");
    v.setValueForMode(c.modes[0].modeId, n);
    style.setBoundVariable(f, v);
  }
  expect([text.lineHeight, text.letterSpacing, text.fontSize]).toEqual([{ unit: "PIXELS", value: 30 }, { unit: "PIXELS", value: 2 }, 18]);
});

test.each(["VERTICAL", "HORIZONTAL"])("a %s layout as big as what it holds stays so when all of that fills it across", async (mode) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const c = row(make("Component"), mode, 2);
  const boxes = ["One", "Three words here"].map((characters) => {
    const b = row(make("Frame"), "HORIZONTAL", 1);
    const text = make("Text");
    text.characters = characters;
    b.appendChild(text);
    c.appendChild(b);
    return b;
  });
  const [short, long] = boxes.map((b) => [b.width, b.height]);
  const before = [c.width, c.height];
  for (const b of boxes) b[mode === "VERTICAL" ? "layoutSizingHorizontal" : "layoutSizingVertical"] = "FILL";
  expect([c.width, c.height]).toEqual(before);
  expect(boxes.map((b) => [b.width, b.height])).toEqual(mode === "VERTICAL" ? [long, long] : [short, long]);
});

test("a slot's line can take room too", () => {
  const c = row(make("Component"));
  const slot = c.createSlot();
  slot.layoutMode = "HORIZONTAL";
  slot.layoutSizingHorizontal = slot.layoutSizingVertical = "HUG";
  block(slot, 25, 17);
  const thin = [slot.width, slot.height];
  Object.assign(slot, { strokes: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }], strokeWeight: 3, strokeAlign: "INSIDE" });
  slot.strokesIncludedInLayout = true;
  expect([thin, slot.strokesIncludedInLayout, slot.width, slot.height]).toEqual([[25, 17], true, 31, 23]);
});

test("a drawing is as wide as it says, whatever comes before that", () => {
  const n = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" stroke-width="2" width="16" height="12" viewBox="0 0 24 18"><path stroke="#000" stroke-width="2" d="M0 0L24 18"/></svg>');
  expect([n.width, n.height]).toEqual([16, 12]);
});

// The third and the fourth round, the same evening.
test.each<[string, string[], string]>([
  ["COLOR", ["ALL_FILLS", "STROKE_COLOR"], "ALL_FILLS STROKE_COLOR"],
  ["COLOR", ["ALL_FILLS", "FRAME_FILL"], "refused"],
  ["COLOR", ["ALL_SCOPES", "ALL_FILLS"], "refused"],
  ["FLOAT", ["COLOR_OPACITY"], "COLOR_OPACITY"],
  ["FLOAT", ["TEXT_CONTENT", "OPACITY"], "TEXT_CONTENT OPACITY"],
  ["FLOAT", ["GAP", "GAP"], "refused"],
  ["FLOAT", [], ""],
  ["STRING", ["FONT_FAMILY", "FONT_STYLE"], "FONT_STYLE FONT_FAMILY"],
  ["BOOLEAN", ["ALL_SCOPES"], "ALL_SCOPES"],
  ["BOOLEAN", [], "refused"],
])("a %s offered in %j: %s", (type, scopes, reads) => {
  const c = figma.variables.createVariableCollection("Offered") as Any;
  const v = figma.variables.createVariable("it", c, type as VariableResolvedDataType);
  expect(v.scopes).toEqual(["ALL_SCOPES"]);
  if (reads === "refused") expect(() => (v.scopes = scopes as VariableScope[])).toThrow("Invalid scope for this variable type");
  else {
    v.scopes = scopes as VariableScope[];
    expect(v.scopes.join(" ")).toBe(reads);
  }
});

/** The width and height of a box and of what it holds, after each of the changes. */
const sizes = (n: Any) => [n, ...n.children].map((c) => [c.width, c.height].map((v) => Math.round(v * 100) / 100));
const FILLS: [string, string, number[][][]][] = [
  ["HORIZONTAL", "along", [[[230, 34], [82, 17], [54, 19], [50, 30], [40, 20]], [[230, 38], [61.33, 34], [63.33, 19], [61.33, 30], [40, 20]], [[230, 38], [56, 34], [58, 19], [56, 30], [56, 20]]]],
  ["HORIZONTAL", "across", [[[230, 34], [82, 30], [54, 19], [50, 30], [40, 20]], [[230, 24], [82, 20], [54, 20], [50, 20], [40, 20]], [[230, 23], [82, 19], [54, 19], [50, 19], [40, 19]]]],
  ["VERTICAL", "along", [[[86, 90], [82, 17], [54, 19], [50, 30], [40, 20]], [[86, 90], [82, 21.33], [54, 23.33], [50, 21.33], [40, 20]], [[86, 90], [82, 21], [54, 23], [50, 21], [40, 21]]]],
  ["VERTICAL", "across", [[[58, 107], [54, 34], [54, 19], [50, 30], [40, 20]], [[58, 107], [54, 34], [54, 19], [54, 30], [40, 20]], [[86, 90], [82, 17], [82, 19], [82, 30], [82, 20]]]],
];
test.each(FILLS)("a %s box that hugs, and what it holds fills it %s: the words, then the boxes, then all", async (mode, way, seen) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const c = row(make("Frame"), mode, 2);
  /** Words as wide here as they were there. */
  const words = (characters: string, width: number) => {
    const t = make("Text");
    Object.assign(t, { characters, fontSize: width / characters.length / 0.6, lineHeight: { unit: "PIXELS", value: 17 } });
    return t;
  };
  const inside = row(make("Frame"), "HORIZONTAL", 1);
  inside.appendChild(words("In a box", 52));
  const [fixed, plain] = [make("Frame"), make("Rectangle")];
  fixed.resize(50, 30);
  plain.resize(40, 20);
  const all = [words("Some words", 82), inside, fixed, plain];
  for (const n of all) c.appendChild(n);
  expect(sizes(c)).toEqual([mode === "HORIZONTAL" ? [230, 34] : [86, 90], [82, 17], [54, 19], [50, 30], [40, 20]]);
  const field = (mode === "HORIZONTAL") === (way === "along") ? "layoutSizingHorizontal" : "layoutSizingVertical";
  for (const [i, some] of [all.slice(0, 1), all.slice(1, 3), all.slice(3)].entries()) {
    for (const n of some) n[field] = "FILL";
    expect(sizes(c), `step ${i + 1}`).toEqual(seen[i]);
  }
  expect([c[field], all[0].textAutoResize]).toEqual(["HUG", field === "layoutSizingHorizontal" ? "HEIGHT" : "NONE"]);
});

test("a column with a least width: what fills it is as wide as that leaves, and as a wider copy does", () => {
  const c = row(make("Component"), "VERTICAL", 4);
  const [a, b] = [row(make("Frame")), row(make("Frame"))];
  block(a, 28, 17);
  block(b, 117, 17);
  for (const n of [a, b]) c.appendChild(n);
  expect(sizes(c)).toEqual([[125, 42], [28, 17], [117, 17]]);
  c.minWidth = 180;
  expect(sizes(c)).toEqual([[180, 42], [28, 17], [117, 17]]);
  for (const n of [a, b]) n.layoutSizingHorizontal = "FILL";
  expect(sizes(c)).toEqual([[180, 42], [172, 17], [172, 17]]);
  const copy = c.createInstance();
  copy.resize(240, copy.height);
  expect(sizes(copy)).toEqual([[240, 42], [232, 17], [232, 17]]);
  expect(sizes(c)[0]).toEqual([180, 42]);
});

test("words that fill their row break into lines, and stop after as many as they may have", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const f = row(make("Frame"));
  f.resize(160, 60);
  const t = make("Text");
  Object.assign(t, { characters: "Some words that go on for a while longer", fontSize: 10, lineHeight: { unit: "PIXELS", value: 17 } });
  f.appendChild(t);
  block(f, 16, 16);
  t.layoutSizingHorizontal = "FILL";
  const now = () => [t.width, t.height, t.textAutoResize, t.maxLines, t.layoutSizingHorizontal, t.layoutSizingVertical];
  expect(now()).toEqual([144, 34, "HEIGHT", null, "FILL", "HUG"]);
  t.textTruncation = "ENDING";
  expect(now()).toEqual([144, 17, "HEIGHT", 1, "FILL", "HUG"]);
  t.maxLines = 2;
  expect(now()).toEqual([144, 34, "HEIGHT", 2, "FILL", "HUG"]);
});

test("the first lines of words can't be lined up in a column", () => {
  const says = "in set_counterAxisAlignItems: counterAxisAlignItems = BASELINE can only be set when layoutMode === HORIZONTAL";
  expect(() => (row(make("Frame"), "VERTICAL").counterAxisAlignItems = "BASELINE")).toThrow(says);
  const f = row(make("Frame"));
  f.counterAxisAlignItems = "BASELINE";
  f.layoutMode = "VERTICAL";
  expect(f.counterAxisAlignItems).toBe("BASELINE");
});

test("a slot's property deleted: a copy with something of its own there loses it, and the slot with it, until the part has one again", async () => {
  const { set, looks } = await twoLooks(true);
  const name = (n: Any, words: string) => Object.assign(n, { name: words });
  for (const c of looks) c.children[1].appendChild(name(make("Rectangle"), "Start"));
  const [own, never] = [looks[0].createInstance(), looks[0].createInstance()];
  own.children[1].appendChild(name(make("Rectangle"), "Mine"));
  const slots = () => [own, never].map((i) => [i.children[1].type, i.children[1].children.map((n: Any) => n.name)]);
  expect(slots()).toEqual([["SLOT", ["Start", "Mine"]], ["SLOT", ["Start"]]]);
  set.deleteComponentProperty(looks[0].children[1].componentPropertyReferences.slotContentId);
  expect(slots()).toEqual([["FRAME", ["Start"]], ["SLOT", ["Start"]]]);
  const old = looks[0].children[1];
  const fresh = looks[0].createSlot();
  for (const n of [...old.children]) fresh.appendChild(n);
  looks[0].insertChild(1, fresh);
  old.remove();
  expect(slots()).toEqual([["SLOT", ["Start"]], ["SLOT", ["Start"]]]);
});

test("what a person puts in a copy's slot stays when the copy shows another look, in a box of its part too", async () => {
  const { set, looks } = await twoLooks();
  let shared = "";
  for (const c of looks) {
    const inside = row(make("Frame"), "VERTICAL", 3);
    c.appendChild(inside);
    const slot = c.createSlot();
    inside.appendChild(slot);
    const its = slot.componentPropertyReferences.slotContentId;
    if (shared) {
      slot.componentPropertyReferences = { slotContentId: shared };
      set.deleteComponentProperty(its);
    } else shared = its;
    block(slot, 10, 10).name = "Start";
  }
  const copy = looks[0].createInstance();
  const held = () => copy.children[1].children[0].children.map((n: Any) => n.name);
  block(copy.children[1].children[0], 5, 5).name = "Mine";
  expect(held()).toEqual(["Start", "Mine"]);
  copy.swapComponent(looks[1]);
  expect(held()).toEqual(["Start", "Mine"]);
});

test("words hold no layers, and say so by having none", () => {
  expect(make("Text").children).toBeUndefined();
  expect(["Text", "Rectangle", "Frame", "Component"].map((type) => "children" in make(type as "Text"))).toEqual([false, false, true, true]);
  expect("children" in make("Component").createInstance()).toBe(true);
});

/** A variable of a colour. */
const colour = (r: number, g: number, b: number, a = 1) => {
  const c = figma.variables.createVariableCollection("Colours") as Any;
  const v = figma.variables.createVariable("it", c, "COLOR");
  const is = (r: number, g: number, b: number, a = 1) => v.setValueForMode(c.modes[0].modeId, { r, g, b, a });
  is(r, g, b, a);
  return { v, is, alias: figma.variables.createVariableAlias(v) };
};
const DOWN = [[0, 1, 0], [-1, 0, 1]];
const stops = (...at: number[]) => at.map((position, i) => ({ position, color: { r: i % 2, g: 0, b: 0, a: 1 } }));

test("a gradient keeps each stop's tie, and shows what its variable is by now, in copies too", () => {
  const [red, blue] = [colour(1, 0, 0), colour(0, 0, 1, 0.5)];
  const c = make("Component");
  const stop = (position: number, { alias }: ReturnType<typeof colour>) => ({ position, color: { r: 0, g: 0, b: 0, a: 1 }, boundVariables: { color: alias } });
  c.fills = [{ type: "GRADIENT_LINEAR", gradientTransform: DOWN, gradientStops: [stop(0, red), stop(1, blue)] }];
  const read = (r: object) => [{ type: "GRADIENT_LINEAR", visible: true, opacity: 1, blendMode: "NORMAL", gradientTransform: DOWN, gradientStops: [{ position: 0, color: r, boundVariables: { color: red.alias } }, { position: 1, color: { r: 0, g: 0, b: 1, a: 0.5 }, boundVariables: { color: blue.alias } }] }];
  expect(c.fills).toEqual(read({ r: 1, g: 0, b: 0, a: 1 }));
  expect(c.boundVariables).toEqual({ fills: [red.alias, blue.alias] });
  red.is(1, 1, 0);
  expect(c.fills).toEqual(read({ r: 1, g: 1, b: 0, a: 1 }));
  expect(c.createInstance().fills).toEqual(read({ r: 1, g: 1, b: 0, a: 1 }));
});

test("a gradient's stops may come in any order and share a place, but not lie outside it", () => {
  const n = make("Rectangle");
  const set = (...at: number[]) => {
    n.fills = [{ type: "GRADIENT_LINEAR", gradientTransform: DOWN, gradientStops: stops(...at) }];
    return n.fills[0].gradientStops.map((s: Any) => s.position);
  };
  expect([set(0.75, 0.25), set(0, 0.5, 0.5, 1), set(0)]).toEqual([[0.75, 0.25], [0, 0.5, 0.5, 1], [0]]);
  expect(() => set(0, 1.5)).toThrow('Property "fills" failed validation: Too big: expected number to be <=1 at [0].gradientStops[1].position');
  expect(() => set(-0.5, 1)).toThrow('Property "fills" failed validation: Too small: expected number to be >=0 at [0].gradientStops[0].position');
});

test("a shadow says of itself that it shows behind what is seen through, and follows its variable, how faint it is too", () => {
  const faint = colour(0, 0, 0, 0.25);
  const shadow = { type: "DROP_SHADOW", visible: true, radius: 4, color: { r: 0, g: 0, b: 0, a: 1 }, offset: { x: 0, y: 4 }, spread: 0, blendMode: "NORMAL" } as const;
  const tied = figma.variables.setBoundVariableForEffect(shadow, "color", faint.v);
  expect(tied).toEqual({ ...shadow, boundVariables: { color: faint.alias } });
  expect(shadow).not.toHaveProperty("boundVariables");
  const c = make("Component");
  c.effects = [tied, { ...shadow, type: "INNER_SHADOW" }];
  const read = (a: number) => [{ ...shadow, color: { r: 0, g: 0, b: 0, a }, boundVariables: { color: faint.alias }, showShadowBehindNode: true }, { ...shadow, type: "INNER_SHADOW", boundVariables: {} }];
  expect(c.effects).toEqual(read(0.25));
  expect(c.boundVariables).toEqual({ effects: [faint.alias] });
  faint.is(0, 0, 0, 0.5);
  expect(c.createInstance().effects).toEqual(read(0.5));
});

test("smoothed corners go from 0 to 1, and copies have them", () => {
  const c = make("Component");
  expect([c.cornerSmoothing, make("Rectangle").cornerSmoothing]).toEqual([0, 0]);
  c.cornerSmoothing = 0.75;
  expect(c.createInstance().cornerSmoothing).toBe(0.75);
  expect(() => (c.cornerSmoothing = 1.5)).toThrow('Property "cornerSmoothing" failed validation: Too big: expected number to be <=1');
});

const shadow = (y: number, spread = 0, radius = 0) => ({ type: "DROP_SHADOW", visible: true, blendMode: "NORMAL", color: { r: 1, g: 0, b: 0, a: 1 }, offset: { x: 0, y }, spread, radius });
test.each<[string, Any, Any, number[]]>([
  ["moved down", {}, shadow(10), [0, 0, 0, 10]],
  ["grown", {}, shadow(10, 4), [4, 0, 4, 14]],
  ["made smaller", {}, shadow(10, -4), [0, 0, 0, 6]],
  ["soft", {}, shadow(0, 0, 8), [8, 8, 8, 8]],
  ["round a line outside", { strokes: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }], strokeWeight: 4, strokeAlign: "OUTSIDE" }, shadow(8), [4, 4, 4, 12]],
  ["round a line inside", { strokes: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }], strokeWeight: 4 }, shadow(8), [0, 0, 0, 8]],
  ["of a box with no colour", { fills: [] }, shadow(10), [0, 0, 0, 0]],
  ["inside", {}, { ...shadow(10, 4), type: "INNER_SHADOW" }, [0, 0, 0, 0]],
])("how far past its box a shadow reaches, left, up, right and down: %s", (_, look, effect, past) => {
  const f = make("Frame");
  Object.assign(f, look, { effects: [effect] });
  const [b, r] = [f.absoluteBoundingBox, f.absoluteRenderBounds];
  expect([b.x - r.x, b.y - r.y, r.x + r.width - b.x - b.width, r.y + r.height - b.y - b.height]).toEqual(past);
});

test("a shadow of words can't be grown", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const t = make("Text");
  t.effects = [shadow(1, 4, 2)];
  expect(t.effects[0]).toMatchObject({ spread: 0, radius: 2 });
});

const SHAPES = `<path d="M4 4h16v16H4z" fill="#000"/>`;
test.each<[string, string, Any]>([
  ["a mask on a group", `<mask id="a"><rect width="24" height="24" fill="#fff"/></mask><g mask="url(#a)">${SHAPES}</g>`, ["GROUP", ["GROUP", "mask", ["VECTOR"]], ["GROUP", ["VECTOR"]]]],
  ["a mask with a hole", `<mask id="a"><rect width="24" height="24" fill="#fff"/><circle cx="12" cy="12" r="5" fill="#000"/></mask><path mask="url(#a)" d="M2 2h20v20H2z" fill="#000"/>`, ["GROUP", ["GROUP", "mask", ["VECTOR"], ["VECTOR"]], ["VECTOR"]]],
  ["a clip path", `<clipPath id="a"><circle cx="12" cy="12" r="8"/></clipPath><path clip-path="url(#a)" d="M2 2h20v20H2z" fill="#000"/>`, ["GROUP", ["GROUP", "mask", ["VECTOR"]], ["VECTOR"]]],
  ["a faded group", `<g opacity="0.4">${SHAPES}</g>`, ["GROUP", ["VECTOR"]]],
  ["a shape with a transform", `<path transform="rotate(45 12 12)" d="M6 6h12v12H6z" fill="#000"/>`, ["VECTOR"]],
])("what a drawing becomes: %s", (_, inside, becomes) => {
  const see = (n: Any): Any => [n.type, ...(n.isMask ? ["mask"] : []), ...(n.children ?? []).map(see)];
  const drawing = figma.createNodeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">${inside}</svg>`) as Any;
  expect(see(drawing)).toEqual(["FRAME", becomes]);
  const group = drawing.findAll((n: Any) => n.type === "GROUP")[0];
  // A group has no colour and no line of its own, and says nothing when asked for one.
  if (group) expect([group.fills, group.strokes, group.strokeWeight]).toEqual([undefined, undefined, undefined]);
});

test("a duplicate a plugin makes lands on the page, not beside what it was made from", async () => {
  const { set, looks } = await twoLooks();
  const twin = looks[1].clone();
  expect([twin.parent, twin.name, set.children.length]).toEqual([figma.currentPage, looks[1].name, 2]);
});

test("a part with two looks of one name says nothing about itself, and neither do its copies", async () => {
  const { set, looks } = await twoLooks();
  const copy = looks[0].createInstance();
  set.appendChild(looks[1].clone());
  expect(() => set.componentPropertyDefinitions).toThrow("in get_componentPropertyDefinitions: Component set has existing errors");
  expect(() => copy.componentProperties).toThrow("in get_componentProperties: Component set for node has existing errors");
});

test("a look that is deleted is the same one to its copies, with all that is written on it", async () => {
  const { looks } = await twoLooks();
  looks[1].setSharedPluginData("probe", "key", "dark");
  const copy = looks[1].createInstance();
  const id = looks[1].id;
  looks[1].remove();
  const main = (await copy.getMainComponentAsync()) as Any;
  expect([main.id === id, main.getSharedPluginData("probe", "key"), main.getSharedPluginDataKeys("probe"), copy.getSharedPluginData("probe", "key")]).toEqual([true, "dark", ["key"], "dark"]);
});

test("a collection that is removed takes its variables with it", async () => {
  const { v } = colour(1, 0, 0);
  const [c] = (await figma.variables.getLocalVariableCollectionsAsync()) as Any[];
  c.remove();
  expect([await figma.variables.getLocalVariableCollectionsAsync(), await figma.variables.getVariableByIdAsync(v.id)]).toEqual([[], null]);
});

test.each(["Frame", "Component", "slot"])("a %s counts the room its line takes from the moment it is a row, and still once it was none for a while", (kind) => {
  const n = kind === "slot" ? make("Component").createSlot() : make(kind as "Frame");
  const says = [n.strokesIncludedInLayout];
  for (const mode of ["HORIZONTAL", "NONE", "VERTICAL"]) {
    n.layoutMode = mode;
    says.push(n.strokesIncludedInLayout);
  }
  expect(says).toEqual([false, true, true, true]);
});

test("a slot's property can be made by its name, but not without a value", async () => {
  const { set, looks } = await twoLooks(true);
  set.deleteComponentProperty(looks[0].children[1].componentPropertyReferences.slotContentId);
  expect(() => set.addComponentProperty("Slot", "SLOT")).toThrow("Required value missing");
  const id = set.addComponentProperty("Slot", "SLOT", "");
  for (const c of looks) c.children[1].componentPropertyReferences = { slotContentId: id };
  expect(looks.map((c: Any) => [c.children[1].type, c.children[1].name])).toEqual([["SLOT", "Slot"], ["SLOT", "Slot"]]);
});

test.each([[1.4, 2, 3], [19.5, 20, 39], [22.4, 23, 45], [22.6, 23, 46]])("words in lines %s high: one takes %s and two take %s, rounded up to whole pixels", async (value, one, two) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const heights = ["Words", "Words\nand more"].map((characters) => Object.assign(make("Text"), { characters, lineHeight: { unit: "PIXELS", value } }).height);
  expect(heights).toEqual([one, two]);
});

test.each<[string, number, number, number[]]>([
  ["MIN", 100, 8, [4, 52, 110]],
  ["MIN", 220, 0, [4, 44, 94]],
  ["CENTER", 100, 8, [-33, 15, 73]],
  ["CENTER", 220, 8, [27, 75, 133]],
  ["MAX", 100, 8, [-70, -22, 36]],
  ["MAX", 220, 0, [66, 106, 156]],
  ["SPACE_BETWEEN", 100, 8, [4, 44, 94]],
  ["SPACE_BETWEEN", 220, 8, [4, 75, 156]],
])("a row that puts what it holds %s, %s wide and with a gap of %s: where each stands, with room for all or not", (primaryAxisAlignItems, width, itemSpacing, at) => {
  const f = row(make("Frame"), "HORIZONTAL", 4);
  const held = [40, 50, 60].map((w) => block(f, w, 10));
  Object.assign(f, { itemSpacing, primaryAxisAlignItems });
  f.resize(width, 18);
  expect(held.map((b) => [b.x, b.y])).toEqual(at.map((x) => [x, 4]));
});

test("a row as big as what it holds leaves its gap out when it spreads what is in it, until it has a least width", () => {
  const f = row(make("Frame"), "HORIZONTAL", 4);
  const held = [40, 50].map((w) => block(f, w, 10));
  f.itemSpacing = 8;
  expect(f.width).toBe(106);
  f.primaryAxisAlignItems = "SPACE_BETWEEN";
  expect([f.width, f.itemSpacing, ...held.map((b) => b.x)]).toEqual([98, 8, 4, 44]);
  f.minWidth = 200;
  expect([f.width, ...held.map((b) => b.x)]).toEqual([200, 4, 146]);
});

test("an empty box holds its row open by the size it has, but not where it fills", () => {
  const f = row(make("Frame"), "HORIZONTAL", 2);
  block(f, 20, 10);
  const empty = row(make("Frame"), "HORIZONTAL", 3);
  f.appendChild(empty);
  expect([box(f), box(empty)]).toEqual([[0, 0, 124, 104], [22, 2, 100, 100]]);
  empty.layoutSizingVertical = "FILL";
  expect([box(f), box(empty)]).toEqual([[0, 0, 124, 14], [22, 2, 100, 10]]);
});

test("what fills along a row fills along the column it becomes, and keeps the width it had", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const f = make("Frame");
  f.layoutMode = "HORIZONTAL";
  f.resize(200, 100);
  const text = Object.assign(make("Text"), { characters: "Words", textAutoResize: "HEIGHT" });
  const held = [block(f, 20, 20), text];
  f.appendChild(text);
  for (const n of held) n.layoutSizingHorizontal = "FILL";
  f.layoutMode = "VERTICAL";
  expect(held.map((n) => [n.layoutSizingHorizontal, n.layoutSizingVertical, n.width, n.height])).toEqual([["FIXED", "FILL", 100, 50], ["FIXED", "FILL", 100, 50]]);
});

test("a copy with a size of its own, given another look: it takes the new one's width, and keeps the height both have", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const looks = ["Words", "Longer words"].map((characters, i) => {
    const c = Object.assign(row(make("Component"), "HORIZONTAL", 4), { name: `Is=${i}` });
    c.appendChild(Object.assign(make("Text"), { characters }));
    return c;
  });
  figma.combineAsVariants(looks, figma.currentPage);
  const copy = looks[0].createInstance();
  copy.resize(240, 60);
  copy.swapComponent(looks[1]);
  expect([copy.width, copy.height, copy.layoutSizingHorizontal, copy.layoutSizingVertical]).toEqual([looks[1].width, 60, "FIXED", "FIXED"]);
  copy.opacity = 0.5;
  copy.layoutSizingHorizontal = "HUG";
  copy.swapComponent(looks[0]);
  expect([copy.width, copy.height, copy.opacity]).toEqual([looks[0].width, 60, 0.5]);
});

test("a copy that fills stays as wide as its box in another look, and one with a least width no narrower", async () => {
  const looks = [30, 50].map((w, i) => {
    const c = Object.assign(row(make("Component")), { name: `Is=${i}` });
    block(c, w, 25);
    return c;
  });
  figma.combineAsVariants(looks, figma.currentPage);
  const f = make("Frame");
  f.layoutMode = "VERTICAL";
  f.resize(300, 200);
  const copy = looks[0].createInstance();
  f.appendChild(copy);
  copy.layoutSizingHorizontal = "FILL";
  copy.swapComponent(looks[1]);
  expect([copy.width, copy.layoutSizingHorizontal, copy.layoutSizingVertical]).toEqual([300, "FILL", "HUG"]);
  copy.layoutSizingHorizontal = "HUG";
  copy.minWidth = 120;
  copy.swapComponent(looks[0]);
  expect([copy.width, copy.layoutSizingHorizontal, copy.minWidth]).toEqual([120, "HUG", 120]);
});

test.each([["LEFT", "MAX"], ["LEFT", "CENTER"], ["RIGHT", "MAX"], ["CENTER", "CENTER"]])("words out of the row, lined up %s and held %s, grow away from the side they are lined up with, in copies too", async (textAlignHorizontal, horizontal) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const c = make("Component");
  c.layoutMode = "HORIZONTAL";
  c.resize(200, 40);
  const text = Object.assign(make("Text"), { characters: "3", textAlignHorizontal });
  c.appendChild(text);
  Object.assign(text, { layoutPositioning: "ABSOLUTE", constraints: { horizontal, vertical: "MIN" } });
  text.x = 150;
  const key = c.addComponentProperty("Words", "TEXT", "3");
  text.componentPropertyReferences = { characters: key };
  const copy = c.createInstance();
  const at = (n: Any) => ({ LEFT: n.x, RIGHT: n.x + n.width, CENTER: n.x + n.width / 2 })[textAlignHorizontal] as number;
  const was = at(text);
  copy.setProperties({ [key]: "99 and more" });
  expect(at(copy.children[0])).toBeCloseTo(was, 3);
  text.characters = "99 and more";
  expect(at(text)).toBeCloseTo(was, 3);
  c.resize(300, 40);
  expect(at(text)).toBeCloseTo(was + (horizontal === "MAX" ? 100 : 50), 3);
});

test("a copy held to the right keeps its side when its part grows, and one held to both sides its width", () => {
  const badge = make("Component");
  badge.resize(30, 20);
  const c = make("Component");
  c.layoutMode = "VERTICAL";
  c.resize(200, 100);
  const [right, both] = ["MAX", "STRETCH"].map((horizontal) => {
    const copy = badge.createInstance();
    c.appendChild(copy);
    return Object.assign(copy, { layoutPositioning: "ABSOLUTE", constraints: { horizontal, vertical: "MIN" } });
  });
  Object.assign(right, { x: 162, y: 4 });
  both.resize(180, 20);
  Object.assign(both, { x: 10, y: 40 });
  c.resize(300, 100);
  badge.resize(50, 20);
  expect([box(right), box(both)]).toEqual([[242, 4, 50, 20], [10, 40, 280, 20]]);
  c.appendChild(right);
  expect([right.layoutPositioning, right.constraints.horizontal, box(right)]).toEqual(["ABSOLUTE", "MAX", [242, 4, 50, 20]]);
});

test("a colour from a variable reads as the variable is now, how see-through it is too, and stays once that is gone", () => {
  const c = figma.variables.createVariableCollection("Colours");
  const v = figma.variables.createVariable("it", c, "COLOR");
  v.setValueForMode(c.modes[0].modeId, { r: 1, g: 0, b: 0, a: 0.25 });
  const n = make("Rectangle");
  n.fills = [figma.variables.setBoundVariableForPaint({ type: "SOLID", color: { r: 0, g: 0, b: 0 } }, "color", v)];
  expect(n.fills).toMatchObject([{ color: { r: 1, g: 0, b: 0 }, opacity: 0.25 }]);
  v.setValueForMode(c.modes[0].modeId, { r: 0, g: 1, b: 0, a: 1 });
  expect(n.fills).toMatchObject([{ color: { r: 0, g: 1, b: 0 }, opacity: 1 }]);
  c.remove();
  expect(n.fills).toMatchObject([{ color: { r: 0, g: 1, b: 0 }, opacity: 1, boundVariables: { color: { id: v.id } } }]);
});

test("a copy may be made smaller with all its lines, and says by how much; made smaller only in size, its lines stay as wide", () => {
  const icon = make("Component");
  icon.resize(24, 24);
  const drawing = figma.createNodeFromSvg('<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 12h16" stroke="#000" stroke-width="2"/></svg>');
  icon.appendChild(drawing);
  drawing.constraints = { horizontal: "SCALE", vertical: "SCALE" };
  const line = (copy: Any) => copy.children[0].children[0].strokeWeight;
  const [sized, scaled] = [icon.createInstance(), icon.createInstance()];
  sized.resize(16, 16);
  scaled.rescale(16 / 24);
  expect([sized.width, sized.scaleFactor, line(sized)]).toEqual([16, 1, 2]);
  expect([scaled.width, scaled.height]).toEqual([16, 16]);
  expect(scaled.scaleFactor).toBeCloseTo(0.667, 3);
  expect(line(scaled)).toBeCloseTo(1.333, 3);
  const button = row(make("Component"), "HORIZONTAL", 6);
  button.appendChild(scaled);
  const inCopy = button.createInstance().children[0] as Any;
  expect(box(inCopy)).toEqual([6, 6, 16, 16]);
  expect(line(inCopy)).toBeCloseTo(1.333, 3);
  scaled.rescale(1);
  expect(scaled.width).toBe(16);
});

test("a drawing can be made a part as it is: it lays nothing out, and cuts off what lies outside it", () => {
  const drawing = figma.createNodeFromSvg('<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 12h16"/><g><path d="M4 4h4v4H4z"/></g></svg>');
  const part = (figma as Any).createComponentFromNode(drawing);
  expect([part.type, part.name, box(part), part.layoutMode, part.clipsContent]).toEqual(["COMPONENT", "Frame", [0, 0, 24, 24], "NONE", true]);
  expect(part.children.map((n: Any) => [n.type, n.constraints, n.fills?.length])).toEqual([["VECTOR", { horizontal: "SCALE", vertical: "SCALE" }, 1], ["GROUP", undefined, undefined]]);
  expect((drawing as Any).removed).toBe(true);
  expect(part.createInstance().children).toHaveLength(2);
});

test("a colour written as color() in a drawing comes out black", () => {
  const drawing = figma.createNodeFromSvg('<svg width="24" height="24" viewBox="0 0 24 24"><path fill="color(srgb 1 0 0)"/><path fill="rgb(255, 0, 0)"/><path stroke="#0f0" fill="none"/></svg>') as Any;
  const [black, red, green] = [[0, 0, 0], [1, 0, 0], [0, 1, 0]].map(([r, g, b]) => ({ r, g, b }));
  expect(drawing.children.map((n: Any) => [...n.fills, ...n.strokes].map((p: Any) => p.color))).toEqual([[black], [red], [green]]);
});

test("no more than 100 kB can be kept in one place", () => {
  const n = make("Rectangle");
  n.setSharedPluginData("some_space", "all", "x".repeat(90_000));
  expect(() => n.setSharedPluginData("some_space", "all", "x".repeat(110_000))).toThrow("in setSharedPluginData: This pluginData entry exceeds 100 kB per entry limit.");
});

test("a copy of a part whose words are in a font that isn't loaded can say something else, but nobody can write on them", async () => {
  const { figma: file, again } = standIn({ fonts: ["Inter Regular", "Lora Italic"] });
  Object.assign(globalThis, { figma: file });
  await figma.loadFontAsync({ family: "Lora", style: "Italic" });
  const c = row(make("Component"));
  const text = Object.assign(make("Text"), { fontName: { family: "Lora", style: "Italic" }, characters: "Mine" });
  c.appendChild(text);
  const prop = c.addComponentProperty("Words", "TEXT", "Mine");
  text.componentPropertyReferences = { characters: prop };
  again();
  await figma.currentPage.loadAsync();
  const copy = c.createInstance();
  copy.setProperties({ [prop]: "Yours" });
  expect(copy.children[0].characters).toBe("Yours");
  c.editComponentProperty(prop, { defaultValue: "Theirs" });
  expect(text.characters).toBe("Theirs");
  c.insertChild(0, text);
  text.layoutSizingHorizontal = "FIXED";
  for (const [field, to] of [["fontSize", 20], ["textAutoResize", "HEIGHT"], ["characters", "No"]]) expect(() => (text[field] = to)).toThrow('Cannot write to node with unloaded font "Lora Italic"');
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const style = figma.createTextStyle();
  await text.setTextStyleIdAsync(style.id);
  expect(text.fontName).toMatchObject({ family: "Inter", style: "Regular" });
});

test("a font that can be varied says so of each of its styles, in a text and in a text style; one that can't doesn't", async () => {
  Object.assign(globalThis, { figma: standIn({ fonts: ["Inter Regular", "Inter/Semi Bold", "Inter Italic", "JetBrains Mono Bold", "Arial Bold"] }).figma });
  const says = async (family: string, style: string) => {
    await figma.loadFontAsync({ family, style });
    const [text, named] = [make("Text"), figma.createTextStyle() as Any];
    text.fontName = { family, style };
    named.fontName = { family, style };
    expect(named.fontName).toEqual(text.fontName);
    expect(text.fontName).toMatchObject({ family, style });
    return [text.fontName.variationSettings, text.fontWeight];
  };
  expect(await says("Inter", "Regular")).toEqual([{ slnt: 0, wght: 400 }, 400]);
  expect(await says("Inter", "Semi Bold")).toEqual([{ slnt: 0, wght: 600 }, 600]);
  expect(await says("Inter", "Italic")).toEqual([{ slnt: -10, wght: 400 }, 400]);
  expect(await says("JetBrains Mono", "Bold")).toEqual([{ wght: 700 }, 700]);
  expect(await says("Arial", "Bold")).toEqual([undefined, 700]);
});

test("a weight tied in a font that can't be varied is the nearest it has, the bolder of two as near, and has to be loaded first", async () => {
  Object.assign(globalThis, { figma: standIn({ fonts: ["Poppins Regular", "Poppins SemiBold", "Poppins Bold"] }).figma });
  await figma.loadFontAsync({ family: "Poppins" });
  const c = figma.variables.createVariableCollection("Type");
  const weight = figma.variables.createVariable("weight", c, "FLOAT");
  const to = (n: number) => weight.setValueForMode(c.modes[0].modeId, n);
  to(650);
  const style = figma.createTextStyle() as Any;
  style.fontName = { family: "Poppins", style: "Regular" };
  style.setBoundVariable("fontWeight", weight);
  expect(style.fontName).toEqual({ family: "Poppins", style: "Bold" });
  Object.assign(globalThis, { figma: standIn({ fonts: ["Helvetica Neue/Regular", "Helvetica Neue/Medium"] }).figma });
  await figma.loadFontAsync({ family: "Helvetica Neue", style: "Regular" });
  const [d, other] = [figma.variables.createVariableCollection("Type"), figma.createTextStyle() as Any];
  const its = figma.variables.createVariable("weight", d, "FLOAT");
  its.setValueForMode(d.modes[0].modeId, 400);
  other.fontName = { family: "Helvetica Neue", style: "Regular" };
  other.setBoundVariable("fontWeight", its);
  expect(() => its.setValueForMode(d.modes[0].modeId, 500)).toThrow('unloaded font "Helvetica Neue Medium"');
  expect(other.fontName.style).toBe("Regular");
});

test.each(["DROP_SHADOW", "INNER_SHADOW"])("a %s loses a spread of its own when anything else of it is tied, until it is given again", (type) => {
  const [ink, collection] = [colour(0, 0, 0, 0.6), figma.variables.createVariableCollection("Sizes")];
  const size = figma.variables.createVariable("size", collection, "FLOAT");
  size.setValueForMode(collection.modes[0].modeId, 3);
  const cast: Any = { type, offset: { x: 1, y: 2 }, radius: 1, spread: 4, color: { r: 0, g: 0, b: 0, a: 1 }, visible: true, blendMode: "NORMAL" };
  const tie = (e: Any, field: Any) => figma.variables.setBoundVariableForEffect(e, field, field === "color" ? ink.v : size) as Any;
  const reads = (e: Any) => {
    const f = make("Frame");
    f.effects = [e];
    return [f.effects[0].offset.x, f.effects[0].radius, f.effects[0].spread];
  };
  expect([reads(cast), reads(tie(cast, "color")), reads(tie(cast, "radius")), reads(tie(cast, "offsetX"))]).toEqual([[1, 1, 4], [1, 1, 0], [1, 3, 0], [3, 1, 0]]);
  expect([reads({ ...tie(cast, "color"), spread: 4 }), reads(tie(cast, "spread")), reads(tie(tie(cast, "color"), "spread")), reads(tie(tie(cast, "spread"), "color"))]).toEqual([[1, 1, 4], [1, 1, 3], [1, 1, 3], [1, 1, 3]]);
});

/** A part with a slot, and another part that has a copy of it. */
const shelled = () => {
  const shell = row(make("Component"), "HORIZONTAL", 4);
  shell.name = "Shell";
  shell.createSlot().name = "Body";
  const card = row(make("Component"), "HORIZONTAL", 4);
  card.name = "Card";
  const inner = shell.createInstance();
  card.appendChild(inner);
  return { shell, card, body: () => inner.children[0] };
};
const tree = (n: Any): Any => [n.type, n.name, ...(n.children?.length ? [n.children.map(tree)] : [])];

test("a part's own slot that goes into the slot of a copy is lost without a word: two plain boxes stand there, and its property holds nothing", () => {
  const { card, body } = shelled();
  const own = card.createSlot();
  own.name = "Content";
  block(own, 30, 10);
  body().appendChild(own);
  const plain = ["FRAME", "Content", [["RECTANGLE", "Rectangle"]]];
  expect(tree(body())).toEqual(["SLOT", "Body", [plain, plain]]);
  expect([own.removed, body().children.map((n: Any) => n.componentPropertyReferences), Object.keys(card.componentPropertyDefinitions).map((k) => k.split("#")[0])]).toEqual([true, [null, null], ["Content"]]);
  // In a box that goes there it is a plain box too.
  const other = shelled();
  const held = make("Frame");
  held.name = "box";
  other.card.appendChild(held);
  const slot = other.card.createSlot();
  slot.name = "Content";
  held.appendChild(slot);
  other.body().appendChild(held);
  expect(tree(other.body())).toEqual(["SLOT", "Body", [["FRAME", "box", [["FRAME", "Content"]]]]]);
});

test("what stands in a copy's slot has other ids the next time a plugin runs, with all that is written on it", () => {
  const file = standIn();
  Object.assign(globalThis, { figma: file.figma });
  const { shell } = shelled();
  const copy = shell.createInstance();
  const mine = make("Frame");
  mine.setSharedPluginData("probe", "id", mine.id);
  copy.children[0].appendChild(mine);
  expect(copy.children[0].children[0].id).toBe(mine.id);
  file.again();
  const [is, was] = [copy.children[0].children[0].id, mine.getSharedPluginData("probe", "id")];
  expect([is === was, is.startsWith(`I${copy.id};`), copy.children[0].children[0].getSharedPluginData("probe", "id")]).toEqual([false, true, was]);
});

test("a look that leaves its part is called by its part and its values, and has its words as a property of its own; back in, it has the part's again", async () => {
  const { set, looks, words } = await twoLooks(true);
  const copy = looks[1].createInstance();
  copy.setProperties({ [words]: "Mine" });
  figma.currentPage.appendChild(looks[1]);
  const its = Object.keys(looks[1].componentPropertyDefinitions);
  expect([looks[1].name, its.map((k) => k.split("#")[0]).sort(), its.includes(words)]).toEqual(["Set/Dark/One", ["Slot", "Words"], false]);
  expect([looks[1].children[0].componentPropertyReferences.characters, copy.children[0].characters, copy.componentProperties[its.find((k) => k.startsWith("Words"))!].value]).toEqual([its.find((k) => k.startsWith("Words")), "Mine", "Mine"]);
  expect(Object.keys(set.componentPropertyDefinitions)).toContain(words);
  set.appendChild(looks[1]);
  expect([looks[1].name, looks[1].children[0].componentPropertyReferences.characters, copy.children[0].characters]).toEqual(["Theme=Dark, Fill=One", words, "Mine"]);
  expect(Object.keys(set.componentPropertyDefinitions).filter((k) => k.startsWith("Words"))).toEqual([words]);
});

test("a look whose value has a slash comes back with a name the part can't be read by, until it is named again", () => {
  const looks = ["Size=1/2", "Size=1/4"].map((name) => Object.assign(make("Component"), { name }));
  const set = figma.combineAsVariants(looks, figma.currentPage) as Any;
  set.name = "Chip";
  figma.currentPage.appendChild(looks[1]);
  expect(looks[1].name).toBe("Chip/1/4");
  set.appendChild(looks[1]);
  expect(looks[1].name).toBe("Size=1, Property 2=4");
  expect(() => set.componentPropertyDefinitions).toThrow(/existing errors/);
  looks[1].name = "Size=1/4";
  expect(Object.keys(set.componentPropertyDefinitions)).toEqual(["Size"]);
});

test("words written on a text that has them from a property are the property's from then on, for every look and copy without words of its own", async () => {
  const { looks, words } = await twoLooks();
  const [own, never] = [looks[1].createInstance(), looks[1].createInstance()];
  own.setProperties({ [words]: "Own" });
  looks[0].children[0].characters = "Written";
  expect([...looks, own, never].map((n) => n.children[0].characters)).toEqual(["Written", "Written", "Own", "Written"]);
  looks[1].children[0].componentPropertyReferences = {};
  expect([own, never].map((n) => n.children[0].characters)).toEqual(["Written", "Written"]);
});

test("words cut short that are given a size keep their height to themselves, and are cut no longer once how they take their room is written, the same or not", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  for (const [fills, lines] of [[true, 1], [true, 2], [false, 1]] as const) {
    const f = make("Frame");
    f.layoutMode = "HORIZONTAL";
    f.resize(120, 40);
    const t = Object.assign(make("Text"), { characters: "Words that are a good deal too long for this box" });
    f.appendChild(t);
    const says = () => [t.textAutoResize, t.textTruncation, t.maxLines, t.layoutSizingHorizontal, t.width];
    t.textTruncation = "ENDING";
    t.maxLines = lines;
    if (fills) t.layoutSizingHorizontal = "FILL";
    else t.maxWidth = 80;
    expect(says()).toEqual(fills ? ["HEIGHT", "ENDING", lines, "FILL", 120] : ["WIDTH_AND_HEIGHT", "ENDING", 1, "HUG", 80]);
    t.resize(60, t.height);
    expect(says()).toEqual(["HEIGHT", "ENDING", lines, "FIXED", 60]);
    t.textAutoResize = fills ? "HEIGHT" : "WIDTH_AND_HEIGHT";
    expect(says()).toEqual(fills ? ["HEIGHT", "DISABLED", null, "FIXED", 60] : ["WIDTH_AND_HEIGHT", "DISABLED", null, "HUG", 80]);
    // The other way round it is taken.
    t.textTruncation = "ENDING";
    expect(says().slice(0, 3)).toEqual([fills ? "HEIGHT" : "WIDTH_AND_HEIGHT", "ENDING", 1]);
  }
});

test("a description has no space and no empty line at its ends, and one kind of line end", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const { set, looks } = await twoLooks();
  const v = figma.variables.createVariable("size", figma.variables.createVariableCollection("Sizes"), "FLOAT");
  for (const n of [set, looks[0], v, figma.createTextStyle()] as Any[]) {
    for (const [given, kept] of [["Does it. ", "Does it."], ["\n Does it.\n", "Does it."], ["One.\r\nTwo.\rThree.\t", "One.\nTwo.\nThree."], ["One. \n\n\n  Two  words.", "One. \n\n\n  Two  words."], [" ", ""]]) {
      n.description = given;
      expect(n.description).toBe(kept);
    }
  }
});

test.each([
  // As they were, given their own size, a width, another height, and both.
  ["WIDTH_AND_HEIGHT", false, ["WIDTH_AND_HEIGHT", null], ["HEIGHT", null], ["NONE", null], ["NONE", null]],
  ["WIDTH_AND_HEIGHT", true, ["WIDTH_AND_HEIGHT", 2], ["HEIGHT", 2], ["TRUNCATE", null], ["TRUNCATE", null]],
  ["HEIGHT", false, ["HEIGHT", null], ["HEIGHT", null], ["NONE", null], ["NONE", null]],
  ["HEIGHT", true, ["HEIGHT", 2], ["HEIGHT", 2], ["TRUNCATE", null], ["TRUNCATE", null]],
  ["NONE", false, ["NONE", null], ["NONE", null], ["NONE", null], ["NONE", null]],
  ["NONE", true, ["TRUNCATE", null], ["TRUNCATE", null], ["TRUNCATE", null], ["TRUNCATE", null]],
] as const)("words that are %s, cut short or not (%s), given a size: only another height takes theirs from them", async (how, cut, ...wants) => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  for (const [i, [wider, taller]] of [[0, 0], [-20, 0], [0, 9], [-20, 9]].entries()) {
    const f = make("Frame");
    f.layoutMode = "HORIZONTAL";
    const t = Object.assign(make("Text"), { characters: "Some words that are long" });
    f.appendChild(t);
    t.textAutoResize = how;
    if (how !== "WIDTH_AND_HEIGHT") t.resize(80, t.height);
    if (cut) Object.assign(t, { textTruncation: "ENDING", maxLines: 2 });
    t.resize(t.width + wider, t.height + taller);
    expect([t.textAutoResize, t.maxLines, t.textTruncation]).toEqual([...wants[i], cut ? "ENDING" : "DISABLED"]);
  }
});

test("words cut off and on again are one line, and those that filled a row keep their width out of it", async () => {
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  const f = make("Frame");
  f.layoutMode = "HORIZONTAL";
  f.resize(120, 60);
  const t = Object.assign(make("Text"), { characters: "Some words that are too long for where they are" });
  f.appendChild(t);
  t.layoutSizingHorizontal = "FILL";
  Object.assign(t, { textTruncation: "ENDING", maxLines: 2 });
  // Each line is a whole number of pixels tall.
  expect([t.width, t.height]).toEqual([120, 30]);
  t.layoutPositioning = "ABSOLUTE";
  expect([t.width, t.height, t.textAutoResize, t.maxLines]).toEqual([120, 30, "HEIGHT", 2]);
  t.textTruncation = "DISABLED";
  expect(t.maxLines).toBe(null);
  t.textTruncation = "ENDING";
  expect([t.maxLines, t.height]).toEqual([1, 15]);
});

test("what a copy's slot holds comes along to another look under new numbers: whoever still has hold of it from before has nothing", async () => {
  const { looks } = await twoLooks(true);
  const copy = looks[0].createInstance();
  const mine = make("Rectangle");
  mine.name = "Mine";
  copy.children[1].appendChild(mine);
  mine.setSharedPluginData("probe", "key", "noted");
  copy.swapComponent(looks[1]);
  const [held] = copy.children[1].children;
  expect([held.name, held.getSharedPluginData("probe", "key"), held.id.startsWith(`I${copy.id};`)]).toEqual(["Mine", "noted", true]);
  expect(mine.removed).toBe(true);
  expect(() => mine.name).toThrow(`in get_name: The node with id "${mine.id}" does not exist`);
});

test("a double a plugin makes of a look has none of its part's properties, and a plain box for its slot, in the part again too; one of a whole part has all", async () => {
  const { set, looks } = await twoLooks(true);
  const refs = (n: Any) => n.children.map((c: Any) => [c.type, Object.keys(c.componentPropertyReferences ?? {})]);
  const twin = looks[0].clone();
  const [all, none] = [[["TEXT", ["characters"]], ["SLOT", ["slotContentId"]]], [["TEXT", []], ["FRAME", []]]];
  expect([refs(twin), Object.keys(twin.componentPropertyDefinitions), refs(looks[0])]).toEqual([none, [], all]);
  twin.name = "Theme=Light, Fill=Two";
  set.appendChild(twin);
  expect(refs(twin)).toEqual(none);
  const whole = set.clone();
  expect([Object.keys(whole.componentPropertyDefinitions), refs(whole.children[0])]).toEqual([Object.keys(set.componentPropertyDefinitions), all]);
});

test("a double a person makes of a look comes right after it and keeps its properties; where one property tells the looks apart it has a name of its own, else its original's, and Figma can't read the part", async () => {
  const { set, looks, words } = await twoLooks(true);
  const twin = looks[0].double();
  expect([set.children.indexOf(twin), twin.name, twin.children[0].componentPropertyReferences, twin.children[1].type]).toEqual([1, looks[0].name, { characters: words }, "SLOT"]);
  expect(twin.children[1].componentPropertyReferences).toEqual(looks[0].children[1].componentPropertyReferences);
  expect(() => set.componentPropertyDefinitions).toThrow();
  const part = figma.combineAsVariants(["Theme=Light", "Theme=Dark"].map((name) => Object.assign(make("Component"), { name })), figma.currentPage) as Any;
  part.children[1].double();
  expect(part.children.map((c: Any) => c.name)).toEqual(["Theme=Light", "Theme=Dark", "Theme=Theme3"]);
});

test("a slot without its property is a plain box in every copy, new or not read before, and so is one put in its part's own slot", async () => {
  for (const how of ["deleted", "taken off", "put in a slot"]) {
    const { set, looks } = await twoLooks(true);
    const [look] = looks;
    const slot = look.children[1];
    const before = look.createInstance();
    if (how === "deleted") set.deleteComponentProperty(slot.componentPropertyReferences.slotContentId);
    else if (how === "taken off") slot.componentPropertyReferences = {};
    else look.createSlot().appendChild(slot);
    expect([slot.type, slot.componentPropertyReferences]).toEqual(["SLOT", {}]);
    for (const copy of [before, look.createInstance()]) expect(copy.findAll((n: Any) => n.name === slot.name).map((n: Any) => n.type)).toEqual(["FRAME"]);
  }
});

test("a row that spreads what it holds has no gap left once something in it fills", () => {
  const f = make("Frame");
  f.layoutMode = "HORIZONTAL";
  f.itemSpacing = 10;
  f.resize(200, 100);
  const [first, last] = [block(f, 30, 10), block(f, 20, 10)];
  last.layoutSizingHorizontal = "FILL";
  expect([box(first), box(last)]).toEqual([[0, 0, 30, 10], [40, 0, 160, 10]]);
  f.primaryAxisAlignItems = "SPACE_BETWEEN";
  expect([box(first), box(last), f.itemSpacing]).toEqual([[0, 0, 30, 10], [30, 0, 170, 10], 10]);
});

test("a part is as large as its looks at first; one that lays them out itself keeps to them along the row, whatever size it is given", () => {
  const looks = ["Is=One", "Is=Two"].map((name) => {
    const c = Object.assign(make("Component"), { name });
    c.resize(50, 25);
    return c;
  });
  const set = figma.combineAsVariants(looks, figma.currentPage) as Any;
  const says = () => [set.layoutMode, set.layoutSizingHorizontal, set.layoutSizingVertical, set.width, set.height];
  expect(says()).toEqual(["NONE", "FIXED", "FIXED", 50, 25]);
  set.layoutMode = "HORIZONTAL";
  expect(says()).toEqual(["HORIZONTAL", "HUG", "FIXED", 100, 25]);
  set.resizeWithoutConstraints(400, 200);
  expect(says()).toEqual(["HORIZONTAL", "HUG", "FIXED", 100, 200]);
  set.layoutSizingVertical = "HUG";
  set.resizeWithoutConstraints(400, 200);
  expect(says()).toEqual(["HORIZONTAL", "HUG", "HUG", 100, 25]);
});

test("a copy says what is noted on its part, as it is by now, but for what was noted on the copy; what was emptied there stays empty", () => {
  const c = make("Component");
  for (const key of ["one", "two"]) c.setSharedPluginData("probe", key, "the part's");
  const copy = c.createInstance();
  const says = () => [["one", "two", "three"].map((key) => copy.getSharedPluginData("probe", key)), [...copy.getSharedPluginDataKeys("probe")].sort()];
  expect(says()).toEqual([["the part's", "the part's", ""], ["one", "two"]]);
  copy.setSharedPluginData("probe", "one", "");
  expect(says()).toEqual([["", "the part's", ""], ["two"]]);
  c.setSharedPluginData("probe", "two", "the part's, later");
  c.setSharedPluginData("probe", "three", "new");
  expect(says()).toEqual([["", "the part's, later", "new"], ["three", "two"]]);
});

test("words typed in a copy go with it to another part, under its property of that name", async () => {
  const [one, other] = [await twoLooks(), await twoLooks()];
  const copy = one.looks[0].createInstance();
  copy.setProperties({ [one.words]: "Typed" });
  one.set.remove();
  expect([copy.children[0].characters, copy.componentProperties[one.words].value]).toEqual(["Typed", "Typed"]);
  copy.swapComponent(other.looks[0]);
  expect([copy.children[0].characters, copy.componentProperties[other.words].value]).toEqual(["Typed", "Typed"]);
});

test("what a copy copies lives on when it is deleted: in its part when all of that went, alone and by another name when only the look did", async () => {
  const [whole, look] = [await twoLooks(), await twoLooks()];
  const copies = [whole, look].map((s) => s.looks[0].createInstance());
  whole.set.remove();
  look.looks[0].remove();
  const mains = await Promise.all(copies.map((c) => c.getMainComponentAsync()));
  expect(mains.map((m) => [m.name, m.removed, m.parent?.type ?? null])).toEqual([["Theme=Light, Fill=One", false, "COMPONENT_SET"], ["Set/Light/One", false, null]]);
  expect(copies.map((c) => Object.keys(c.componentProperties).find((k) => k.startsWith("Words#")) === (c === copies[0] ? whole : look).words)).toEqual([true, false]);
});

test("a double of a copy holds what the copy's slots do, known at once by the double and the slot", async () => {
  const { looks } = await twoLooks(true);
  const copy = looks[0].createInstance();
  const mine = make("Rectangle");
  mine.name = "Mine";
  copy.children[1].appendChild(mine);
  const double = copy.clone();
  const [held] = double.children[1].children;
  expect([held.name, held.id.startsWith(`I${double.id};${copy.children[1].id.split(";").at(-1)};`), copy.children[1].children[0].id === mine.id]).toEqual(["Mine", true, true]);
  double.children[1].children[0].name = "Theirs";
  expect([copy.children[1].children[0].name, double.children[1].children[0].name]).toEqual(["Mine", "Theirs"]);
});

/** A file with a font that can be varied, Inter, and one that can't, Poppins, all loaded, and a variable for a family and a weight. */
const varied = async () => {
  Object.assign(globalThis, { figma: standIn({ fonts: ["Inter Regular", "Inter/Semi Bold", "Inter Bold", "Poppins Regular"], axes: { Inter: ["slnt", "wght"] } }).figma });
  await figma.loadFontAsync({ family: "Inter" });
  await figma.loadFontAsync({ family: "Poppins" });
  const c = figma.variables.createVariableCollection("Type");
  const variable = (name: string, type: "STRING" | "FLOAT", value: string | number) => {
    const v = figma.variables.createVariable(name, c, type);
    const set = (to: string | number) => v.setValueForMode(c.modes[0].modeId, to);
    set(value);
    return { v, set };
  };
  return { family: variable("font", "STRING", "Inter"), weight: variable("weight", "FLOAT", 650), style: figma.createTextStyle() as Any };
};

test("a font says its styles, and which ways it can be varied: none for one that can't, an error for one that isn't there", async () => {
  await varied();
  expect((await figma.listAvailableFontsAsync()).map((f) => f.fontName)).toContainEqual({ family: "Inter", style: "Semi Bold" });
  expect([figma.getFontFamilyVariationAxes("Inter"), figma.getFontFamilyVariationAxes("Poppins")]).toEqual([["slnt", "wght"], null]);
  expect(() => figma.getFontFamilyVariationAxes("Lost Sans")).toThrow('in getFontFamilyVariationAxes: Font family "Lost Sans" is not available. Check that you are using the correct family name.');
  await expect(figma.loadFontAsync({ family: "Lost Sans" })).rejects.toThrow('Cannot load font family "Lost Sans": family is not available.');
  await expect(figma.loadFontAsync({ family: "Lost Sans", style: "Regular" })).rejects.toThrow('The font "Lost Sans Regular" could not be loaded');
});

test("a weight between two styles is taken by a font that can be varied, and refused by one that can't", async () => {
  const { style } = await varied();
  style.fontName = { family: "Inter", style: "Regular", variationSettings: { wght: 650 } };
  expect(style.fontName).toEqual({ family: "Inter", style: "Regular", variationSettings: { slnt: 0, wght: 650 } });
  expect(() => (style.fontName = { family: "Poppins", style: "Regular", variationSettings: { wght: 650 } })).toThrow('in set_fontName: "wght" is not a valid variation setting. Font "Poppins" has no variation axes.');
});

test("a style whose family is tied has its style's own weight again; a weight tied stays, in the family tied before or after", async () => {
  const { family, weight, style } = await varied();
  style.fontName = { family: "Inter", style: "Regular", variationSettings: { wght: 650 } };
  style.setBoundVariable("fontFamily", family.v);
  expect(style.fontName.variationSettings.wght).toBe(400);
  style.setBoundVariable("fontWeight", weight.v);
  expect(style.fontName).toMatchObject({ style: "Regular", variationSettings: { wght: 650 } });
  style.setBoundVariable("fontFamily", family.v);
  expect(style.fontName.variationSettings.wght).toBe(650);
  weight.set(600);
  expect(style.fontName).toMatchObject({ style: "Semi Bold", variationSettings: { wght: 600 } });
  weight.set(550);
  expect(style.fontName).toMatchObject({ style: "Semi Bold", variationSettings: { wght: 550 } });
  style.fontName = { family: "Inter", style: "Bold" };
  expect([style.fontName.variationSettings.wght, style.boundVariables]).toEqual([700, {}]);
});
