// What a person moves, doubles or takes out between two Draws, and what they did in things the code then changes: it is
// told from ours, stays theirs, and nothing of it is written over before they have read so.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { checkKit, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { compareSizes } from "../src/compare.ts";
import { draw, plan } from "../src/draw.ts";
import { keep, keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
let file: ReturnType<typeof standIn>;
const every = (key: string): Any[] => figma.root.children.flatMap((p) => (p as Any).findAll((n: Any) => keyOf(n) === key));
const one = (key: string): Any => every(key)[0];
const later = (change: (k: Kit) => void, from = kit) => {
  const next = structuredClone(from);
  change(next);
  expect(checkKit(next)).toEqual([]);
  return next;
};
const partOf = (k: Kit, key: string) => k.components.find((c) => c.key === key)!;
const red = { type: "SOLID", color: { r: 1, g: 0, b: 0 } };
const isRed = (n: Any) => n.fills.length === 1 && n.fills[0].color.r === 1 && n.fills[0].color.g === 0 && !n.fills[0].boundVariables?.color;
const type = async (n: Any, words: string) => {
  await figma.loadFontAsync(n.fontName);
  n.characters = words;
};
const slotIn = (n: Any, name: string): Any => n.findOne((s: Any) => s.type === "SLOT" && s.name === name);
const names = (n: Any): string[] => n.children.map((c: Any) => c.name);
const started = async () => {
  file = standIn();
  (globalThis as Any).figma = file.figma;
};
const planned = async (k = kit) => {
  file.again();
  return (await plan(k)).map((c) => `${c.what}: ${c.says}`);
};
/** Draws, says what the plan did, and sees that nothing is left to do. */
const again = async (k = kit) => {
  const said = await planned(k);
  file.again();
  await draw(k);
  expect((await planned(k)).filter((s) => !s.startsWith("gone"))).toEqual([]);
  return said;
};
/** A second one beside it, as cmd+D makes. */
const twice = (n: Any): Any => {
  const twin = n.clone();
  n.parent.insertChild(n.parent.children.indexOf(n) + 1, twin);
  return twin;
};

beforeEach(async () => {
  await started();
  await draw(kit);
});

const CHIP = "chip/Theme=Light, Fill=Step";
const ROW = "foundations/row/Size and type|space|3";

test("a token's row that goes to a new group brings what a person did to it, and the plan says so", async () => {
  const row = one(ROW);
  await type(row.children.find((n: Any) => n.name === "value"), "Only between cards");
  row.fills = [red];
  const said = await planned(later((k) => void (k.variables.find((v) => v.key === "Size and type/space/3")!.name = "gap/3")));
  expect(said).toContain("by hand: Foundations: Gap, gap/3, value: words were changed by hand from 0.75rem to Only between cards");
  expect(said).toContain("by hand: Foundations: Gap, gap/3: fill was changed by hand from nothing to #ff0000");
  expect(said).toContain("make: Foundations: Gap");
});

test("a part someone deleted is made again round its heading and its grounds, and what they did to those is said", async () => {
  await type(one("chip/heading"), "Chip, for diagrams only");
  one("chip/ground/Light").fills = [red];
  one("chip").remove();
  const said = await planned();
  expect(said).toContain("make: Chip, in 8 looks");
  expect(said).toContain("by hand: Chip: its heading: words were changed by hand from Chip to Chip, for diagrams only");
  expect(said).toContain("by hand: Chip: its light ground: fill was changed by hand from color/paper to #ff0000");
  expect(said.filter((s) => s.startsWith("make: Chip"))).toEqual(["make: Chip, in 8 looks"]);
  await again();
  expect([one("chip/heading").characters, isRed(one("chip/ground/Light"))]).toEqual(["Chip", false]);
});

/** Nav with its bar in a box. */
const boxed = (kind: "frame" | "slot") => later((k) => {
  const nav = partOf(k, "nav");
  if (kind === "slot") nav.props = [{ name: "Shell", kind: "SLOT" }];
  for (const v of nav.variants) v.tree.layers = [{ name: "shell", kind, ...(kind === "slot" ? { prop: "Shell" } : {}), fields: { layoutSizingHorizontal: { value: "FILL", plain: "layout" } }, fills: [], layers: v.tree.layers } as Layer];
});

test("a box someone ungrouped is made again round what it held, and what they did to that is said", async () => {
  await started();
  await draw(boxed("frame"));
  const look = one("nav/Theme=Light");
  const [shell] = look.children;
  const [bar] = shell.children;
  look.appendChild(bar);
  shell.remove();
  bar.opacity = 0.5;
  const said = await planned(boxed("frame"));
  expect(said).toContain("make: Nav, Theme=Light, shell");
  expect(said).toContain("by hand: Nav, Theme=Light, shell, title-bar: its place was changed by hand");
  await again(boxed("frame"));
  expect([one("nav/Theme=Light").children[0].children[0] === bar, bar.removed]).toEqual([true, false]);
});

test("a box that the code makes a slot takes over what it held, with what a person put in it", async () => {
  await started();
  await draw(boxed("frame"));
  const bar = one("nav/Theme=Light").findOne((n: Any) => n.type === "INSTANCE");
  const mine = figma.createFrame() as Any;
  mine.name = "My search box";
  slotIn(bar, "End").appendChild(mine);
  const had = names(slotIn(bar, "End"));
  const said = await again(boxed("slot"));
  expect(said.filter((s) => s.includes("Light"))).toEqual(["change: Nav, Theme=Light, shell is now a slot"]);
  const look = one("nav/Theme=Light");
  expect([look.children.map((n: Any) => n.type), look.children[0].children[0] === bar, bar.removed, mine.removed]).toEqual([["SLOT"], true, false, false]);
  expect(names(slotIn(bar, "End"))).toEqual(had);
});

test("what a person did to a box that the code makes a slot, or gives its first layer, is said before the code's is made", async () => {
  await started();
  await draw(boxed("frame"));
  one("nav/Theme=Light").children[0].fills = [red];
  expect((await again(boxed("slot"))).filter((s) => s.includes("Light"))).toEqual(["change: Nav, Theme=Light, shell is now a slot", "by hand: Nav, Theme=Light, shell: fill was changed by hand from nothing to #ff0000"]);
  await started();
  await draw(kit);
  one("lights/Theme=Light").children[0].fills = [red];
  const next = later((k) => {
    for (const v of partOf(k, "lights").variants) v.tree.layers![0].layers = [{ name: "cross", kind: "text", fields: {}, words: "x", style: k.textStyles[0].key, fills: [] }];
  });
  expect((await again(next)).filter((s) => s.startsWith("by hand"))).toEqual([expect.stringMatching(/^by hand: Lights, Theme=Light, close: fill was changed by hand from .* to #ff0000$/)]);
});

test("what a person did to a layer the code makes another kind of, and to what goes with it, is said first", async () => {
  // The last layer of a nav: a box with words, a drawing and a copy in it, words alone, or a copy.
  const last = (kind: "box" | "words" | "copy") => later((k) => {
    for (const v of partOf(k, "nav").variants) {
      const Theme = v.look.Theme;
      const words: Layer = { name: "extra", kind: "text", fields: {}, words: "New", style: k.textStyles[0].key, fills: [{ value: { r: 0, g: 0, b: 0, a: 1 }, tie: `Colour ${Theme.toLowerCase()}/color/ink` }] };
      const drawing = structuredClone(partOf(k, "theme-switch").variants[0].tree.layers!.find((l) => l.kind === "shape")!);
      const chip: Layer = { name: "chip", kind: "copy", fields: {}, of: "chip", look: { Theme, Fill: "Step" }, set: { Words: "One" } };
      const box: Layer = { name: "extra", kind: "frame", fields: {}, fills: [], layers: [{ ...words, name: "note" }, { ...drawing, name: "icon" }, chip] };
      v.tree.layers!.push({ box, words, copy: { ...chip, name: "extra" } }[kind]);
    }
  });
  await started();
  await draw(last("box"));
  const extra = () => one("nav/Theme=Light").children.at(-1);
  const [note, icon, chip] = extra().children;
  extra().paddingLeft = 12;
  extra().itemSpacing = 6;
  note.fills = [red];
  icon.findOne((n: Any) => n.type === "VECTOR").strokes = [red];
  chip.setProperties({ [Object.keys(chip.componentProperties).find((p) => p.startsWith("Words#"))!]: "Mine" });
  expect((await again(last("words"))).filter((s) => s.includes("Light"))).toEqual([
    "change: Nav, Theme=Light, extra is now text",
    "by hand: Nav, Theme=Light, extra: left padding was changed by hand from 0 to 12",
    "by hand: Nav, Theme=Light, extra: gap was changed by hand from 0 to 6",
    "by hand: Nav, Theme=Light, extra, note: fill was changed by hand from color/ink to #ff0000",
    expect.stringMatching(/^by hand: Nav, Theme=Light, extra, icon: line was changed by hand from .* to #ff0000$/),
    "by hand: Nav, Theme=Light, extra, chip: Words was changed by hand from One to Mine",
  ]);
  extra().fills = [red];
  expect((await again(last("copy"))).filter((s) => s.includes("Light"))).toEqual(["change: Nav, Theme=Light, extra is now a copy", "by hand: Nav, Theme=Light, extra: fill was changed by hand from color/ink to #ff0000"]);
  extra().setProperties({ [Object.keys(extra().componentProperties).find((p) => p.startsWith("Words#"))!]: "Mine" });
  expect((await again(last("box"))).filter((s) => s.includes("Light"))).toEqual(["change: Nav, Theme=Light, extra is now a frame", "by hand: Nav, Theme=Light, extra: Words was changed by hand from One to Mine"]);
  // Nothing was done to these.
  for (const kind of ["words", "copy", "box"] as const) expect((await again(last(kind))).filter((s) => s.startsWith("by hand"))).toEqual([]);
});

test("a copy with something of a person's in it stays when the code no longer has it in that box", async () => {
  await started();
  await draw(boxed("frame"));
  const bar = one("nav/Theme=Light").findOne((n: Any) => n.type === "INSTANCE");
  const mine = figma.createFrame() as Any;
  slotIn(bar, "End").appendChild(mine);
  const next = later((k) => {
    for (const v of partOf(k, "nav").variants) v.tree.layers = [{ name: "shell", kind: "text", fields: {}, words: "Nothing", style: k.textStyles[0].key, fills: [] }];
  });
  expect((await again(next)).filter((s) => s.includes("Light, shell is"))).toEqual(["change: Nav, Theme=Light, shell is now text. What was there holds something of yours, so it stays beside it"]);
  expect([bar.removed, mine.removed]).toEqual([false, false]);
});

test("a look dragged out of its part goes back in with what a person put in it, and the plan says it was out", async () => {
  const look = one("nav/Theme=Light");
  const mine = figma.createFrame() as Any;
  mine.name = "My search box";
  slotIn(look, "End").appendChild(mine);
  const had = names(slotIn(look, "End"));
  (figma.root.children[0] as Any).appendChild(look);
  const said = await again();
  expect(said).toContain("by hand: Nav, Theme=Light: its place was changed by hand");
  expect(said.filter((s) => s.startsWith("make"))).toEqual([]);
  expect([one("nav").children.includes(look), mine.removed, names(slotIn(look, "End"))]).toEqual([true, false, had]);
});

test("the copies of a look that is out of its part are still copies of it", async () => {
  figma.currentPage.appendChild(one("chip/Theme=Dark, Fill=Focus"));
  expect(await again()).toEqual(["by hand: Chip, Theme=Dark, Fill=Focus: its place was changed by hand"]);
});

test("what the copies of a look hold in their slots is there while it is out of its part, or deleted, and after", async () => {
  const look = one("title-bar/Theme=Light");
  const bar = () => one("nav/Theme=Light").findOne((n: Any) => n.type === "INSTANCE");
  const mine = figma.createFrame() as Any;
  mine.name = "My search box";
  slotIn(bar(), "End").appendChild(mine);
  const had = [names(slotIn(bar(), "Title")), names(slotIn(bar(), "End"))];
  expect(had[1]).toContain("My search box");
  figma.currentPage.appendChild(look);
  expect(await planned()).toEqual(["by hand: Title bar, Theme=Light: its place was changed by hand"]);
  await again();
  expect([names(slotIn(bar(), "Title")), names(slotIn(bar(), "End"))]).toEqual(had);
  one("title-bar/Theme=Light").remove();
  expect(await planned()).toEqual(["make: Title bar, Theme=Light", "by hand: Nav, Theme=Light, title-bar: look was changed by hand from title-bar/Theme=Light to one that was deleted"]);
  await again();
  expect([names(slotIn(bar(), "Title")), names(slotIn(bar(), "End")), await planned()]).toEqual([...had, []]);
});

test("what a person did to a look outside its part is said before it is put right", async () => {
  const look = one(CHIP);
  look.fills = [red];
  (figma.root.children[0] as Any).appendChild(look);
  expect(await planned()).toContain("by hand: Chip, Theme=Light, Fill=Step: fill was changed by hand from color/white to #ff0000");
  await again();
  expect([one("chip").children.includes(look), isRed(look)]).toEqual([true, false]);
});

test("a double of a look that a person made their own stays theirs when the look it was made from is deleted", async () => {
  const first = one(CHIP);
  const mine = first.clone();
  Object.assign(mine, { name: "My chip", fills: [red], x: 5000, y: 5000 });
  first.remove();
  expect(await again()).toContain("make: Chip, Theme=Light, Fill=Step");
  expect([mine.name, isRed(mine), mine.parent.type, mine.x]).toEqual(["My chip", true, "PAGE", 5000]);
  expect(one("chip").children.map((n: Any) => n.name)).toContain("Theme=Light, Fill=Step");
});

test("a double of a look that a person keeps in its part, under a name of its own, stays theirs too", async () => {
  const [chip, first] = [one("chip"), one(CHIP)];
  const mine = first.clone();
  chip.appendChild(mine);
  Object.assign(mine, { name: "Theme=Light, Fill=Promo", fills: [red], x: 40, y: chip.height + 60 });
  first.remove();
  expect(await again()).toContain("make: Chip, Theme=Light, Fill=Step");
  expect([mine.name, isRed(mine), names(chip).filter((n) => n === "Theme=Light, Fill=Step").length]).toEqual(["Theme=Light, Fill=Promo", true, 1]);
  // One that has the code's name is put in its place, and what was done to it is said.
  const step = chip.children.find((n: Any) => n.name === "Theme=Light, Fill=Step");
  const next = step.clone();
  step.remove();
  next.fills = [red];
  chip.appendChild(next);
  expect(await again()).toContain("by hand: Chip, Theme=Light, Fill=Step: fill was changed by hand from color/white to #ff0000");
  expect([isRed(next), next.removed, isRed(mine)]).toEqual([false, false, true]);
  // Nor is it one of the code's when none of those is left.
  for (const look of chip.children.slice()) if (look !== mine) look.remove();
  await again();
  expect([mine.name, isRed(mine), chip.children.length]).toEqual(["Theme=Light, Fill=Promo", true, 9]);
});

test("a double of a whole part that a person gave a name of its own stays theirs when the part is deleted", async () => {
  const chip = one("chip");
  const mine = chip.clone();
  one("section/Molecules").appendChild(mine);
  Object.assign(mine, { name: "Promo chip", x: 40, y: 4000 });
  for (const look of mine.children) look.fills = [red];
  chip.remove();
  expect(await again()).toContain("make: Chip, in 8 looks");
  expect([mine.name, mine.children.every(isRed), every("chip").filter((n) => n.type === "COMPONENT_SET").length]).toEqual(["Promo chip", true, 2]);
});

test("a copy a person made of an example, for a page of their own, stays theirs when the example is deleted", async () => {
  const first = one("example/chip-step/light");
  const theirs = figma.createPage();
  await theirs.loadAsync();
  const mine = first.clone();
  theirs.appendChild(mine);
  mine.swapComponent(one("chip/Theme=Light, Fill=Focus"));
  first.remove();
  expect(await again()).toEqual([expect.stringMatching(/^make: The example /)]);
  expect([(await mine.getMainComponentAsync()).name, mine.parent.id, every("example/chip-step/light").length]).toEqual(["Theme=Light, Fill=Focus", theirs.id, 2]);
});

test("a double of a whole part that comes first on the page is a person's: ours is the one that is drawn, checked and compared", async () => {
  const chip = one("chip");
  const twin = chip.clone();
  twin.name = "Chip, my own";
  for (const look of twin.children) {
    look.fills = [red];
    look.paddingLeft = 90;
  }
  one("section/Atoms").appendChild(twin);
  expect(await planned()).toEqual([]);
  expect((await check(kit)).unexplained).toEqual([expect.objectContaining({ layer: "A second Chip" })]);
  expect((await compareSizes(kit)).filter((l) => !l.ok)).toEqual([]);
  const next = later((k) => void (k.variables.find((v) => v.key === "Size and type/space/3")!.value = 14));
  await again(next);
  expect([twin.children.every(isRed), chip.children.some(isRed)]).toEqual([true, false]);
});

/** The kit with a part of three texts in a row, in this order. */
const card = (...texts: string[]) => later((k) => {
  const chip = partOf(k, "chip");
  const words = structuredClone(chip.variants[0].tree.layers![0]);
  delete words.prop;
  const layers = texts.map((name) => ({ ...structuredClone(words), name, words: name }));
  k.components.push({ ...structuredClone(chip), key: "card", name: "Card", props: [], variants: ["Light", "Dark"].map((Theme) => ({ look: { Theme }, size: { width: 300, height: 40 }, texts: texts.length, picture: `pictures/card-${Theme}.png`, tree: { name: "card", kind: "frame", fields: {}, fills: [], layers } })) });
});

test("a double beside a layer of ours keeps its words and its place, whatever the code adds or moves", async () => {
  await started();
  await draw(card("left", "right"));
  const look = one("card/Theme=Light");
  const row = () => look.children.map((n: Any) => n.characters);
  const mine = twice(look.children[0]);
  await type(mine, "My own words");
  expect(await planned(card("left", "right"))).toEqual([]);
  await again(card("left", "right", "last"));
  expect(row()).toEqual(["left", "My own words", "right", "last"]);
  const said = await again(card("last", "right", "left"));
  expect(said.filter((s) => s.includes("Light"))).toEqual(["change: Card, Theme=Light: order goes from left, right, last to last, right, left"]);
  expect(row()).toEqual(["last", "My own words", "right", "left"]);
});

test("in a file whose layers came from another one, ours are known from a person's doubles once it has been drawn there", async () => {
  // What is pasted has new ids, and what the plugin noted on it is the old ones'.
  for (const n of (figma.currentPage as Any).findAll((l: Any) => keyOf(l))) keep(n, "id", `9${n.id}`);
  expect(await again()).toEqual([]);
  const box = one("chip/Theme=Light, Fill=Step");
  const words = one("chip/Theme=Light, Fill=Step/words");
  const twin = twice(words);
  box.insertChild(0, twin);
  twin.fills = [red];
  expect(await again()).toEqual([]);
  expect([box.children[0].id === twin.id, isRed(twin), isRed(words)]).toEqual([true, true, false]);
});

test("a row of the Foundations that a person doubled keeps its words when the code has one size more", async () => {
  const row = one(ROW);
  const twin = twice(row);
  await type(twin.children.find((n: Any) => n.name === "value"), "A note of mine");
  const next = later((k) => {
    const at = k.variables.findIndex((v) => v.key === "Size and type/space/3");
    k.variables.splice(at, 0, { ...structuredClone(k.variables[at]), key: "Size and type/space/0", name: "space/0", css: "--space-0", value: 1, code: "1px" });
  });
  expect((await again(next)).filter((s) => s.includes("by hand"))).toEqual([]);
  expect(twin.children.find((n: Any) => n.name === "value").characters).toBe("A note of mine");
});

test("all of it moved to another page, and the first page deleted: it is found there, and still that project's", async () => {
  const [first] = figma.root.children as Any[];
  const page = figma.createPage() as Any;
  await page.loadAsync();
  page.name = "Library";
  for (const n of [...first.children]) page.appendChild(n);
  await figma.setCurrentPageAsync(page);
  (figma.root.children as Any).splice(0, 1);
  expect(await planned()).toEqual([]);
  const next = later((k) => void (k.variables.find((v) => v.key === "Size and type/space/3")!.value = 14));
  await again(next);
  expect([page.name, keyOf(page)]).toEqual(["Library", "page"]);
  file.again();
  await expect(plan(later((k) => void (k.project = "other")))).rejects.toThrow(/This kit is other's/);
});

test("the page deleted with all that was on it: it is drawn again on an empty one, on the variables that are there", async () => {
  const [first] = figma.root.children as Any[];
  const mine = figma.createPage() as Any;
  await mine.loadAsync();
  mine.name = "My screens";
  mine.appendChild(figma.createFrame());
  await figma.setCurrentPageAsync(mine);
  (figma.root.children as Any).splice((figma.root.children as Any).indexOf(first), 1);
  const count = (await figma.variables.getLocalVariablesAsync()).length;
  await again();
  expect((await figma.variables.getLocalVariablesAsync()).length).toBe(count);
  expect([mine.name, mine.children.length, one("chip").type]).toEqual(["My screens", 1, "COMPONENT_SET"]);
  file.again();
  await expect(plan(later((k) => void (k.project = "other")))).rejects.toThrow(/This kit is other's/);
});
