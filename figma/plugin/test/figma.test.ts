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
  expect(() => (alone.textDecorationThickness = { unit: "PIXELS", value: 2 })).toThrow(/isn't underlined/);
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
  Object.assign(slot, { strokes: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }], strokeWeight: 3, strokeAlign: "INSIDE" });
  const thin = [slot.width, slot.height];
  slot.strokesIncludedInLayout = true;
  expect([thin, slot.strokesIncludedInLayout, slot.width, slot.height]).toEqual([[25, 17], true, 31, 23]);
});

test("a drawing is as wide as it says, whatever comes before that", () => {
  const n = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" stroke-width="2" width="16" height="12" viewBox="0 0 24 18"><path stroke="#000" stroke-width="2" d="M0 0L24 18"/></svg>');
  expect([n.width, n.height]).toEqual([16, 12]);
});
