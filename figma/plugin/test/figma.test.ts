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
  const { set, looks } = await twoLooks(true);
  const slot = looks[0].children[1];
  slot.appendChild(make("Rectangle"));
  set.deleteComponentProperty(slot.componentPropertyReferences.slotContentId);
  expect([slot.type, slot.componentPropertyReferences, slot.children.length]).toEqual(["SLOT", {}, 1]);
  expect(Object.keys(set.componentPropertyDefinitions).filter((k) => /^Slot/.test(k))).toHaveLength(1);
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

test("a slot counts the room its line takes from the moment it is a row", () => {
  const slot = row(make("Component")).createSlot();
  expect(slot.strokesIncludedInLayout).toBe(false);
  slot.layoutMode = "HORIZONTAL";
  expect(slot.strokesIncludedInLayout).toBe(true);
});

test("a slot's property can be made by its name, but not without a value", async () => {
  const { set, looks } = await twoLooks(true);
  set.deleteComponentProperty(looks[0].children[1].componentPropertyReferences.slotContentId);
  expect(() => set.addComponentProperty("Slot", "SLOT")).toThrow("Required value missing");
  const id = set.addComponentProperty("Slot", "SLOT", "");
  for (const c of looks) c.children[1].componentPropertyReferences = { slotContentId: id };
  expect(looks.map((c: Any) => [c.children[1].type, c.children[1].name])).toEqual([["SLOT", "Slot"], ["SLOT", "Slot"]]);
});
