// What the code gives another name is the same thing under it: a token, a part's property, a look. Nothing is drawn twice,
// and what a person did to it, or made of it, goes on.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { checkKit, heldIn, lookName, type Component, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
let file: ReturnType<typeof standIn>;
const page = () => figma.root.children[0] as Any;
const drawn = (key: string): Any => page().findOne((n: Any) => keyOf(n) === key);
const variable = async (key: string) => (await figma.variables.getLocalVariablesAsync()).find((v) => keyOf(v) === key) as Any;
const later = (change: (k: Kit) => void, from = kit) => {
  const next = structuredClone(from);
  change(next);
  expect(checkKit(next)).toEqual([]);
  return next;
};
const partOf = (k: Kit, key: string) => k.components.find((c) => c.key === key)!;
const allLayers = (k: Kit): Layer[] => {
  const go = (l: Layer): Layer[] => [l, ...heldIn(l).flatMap(go)];
  return [...k.components.flatMap((c) => c.variants.map((v) => v.tree)), ...k.examples.map((e) => e.tree)].flatMap(go);
};
const wordsIn = (n: Any): string[] => n.findAll((t: Any) => t.type === "TEXT").map((t: Any) => t.characters);
const names = (n: Any): string[] => n.children.map((c: Any) => c.name);
/** What the plan says, then drawn: Check finds something whenever there is something to do, and nothing is left to do after. */
const again = async (k: Kit) => {
  file.again();
  const said = await plan(k);
  file.again();
  const wrong = (await check(k)).unexplained;
  if (said.some((c) => c.what !== "gone")) expect(wrong).not.toEqual([]);
  file.again();
  await draw(k);
  file.again();
  expect((await plan(k)).filter((c) => c.what !== "gone")).toEqual([]);
  return said.map((c) => c.says);
};
/** A second one beside it, as cmd+D makes. */
const twice = (n: Any): Any => {
  const twin = n.clone();
  n.parent.insertChild(n.parent.children.indexOf(n) + 1, twin);
  return twin;
};

beforeEach(async () => {
  file = standIn();
  (globalThis as Any).figma = file.figma;
  await draw(kit);
});

const SPACE = "Size and type/space/3";
const space = (to: object) => later((k) => void Object.assign(k.variables.find((v) => v.key === SPACE)!, to));

test("a token's new name and its new value are both said, and so is what a person gave it", async () => {
  expect((await plan(space({ name: "space/small", value: 14, code: "14px" }))).map((c) => c.says)).toEqual(["space/small in Size and type: name goes from space/3 to space/small", "space/small in Size and type goes from 12 to 14"]);
  const v = await variable(SPACE);
  const [mode] = Object.keys(v.valuesByMode);
  v.setValueForMode(mode, 20);
  expect((await plan(space({ name: "space/small" }))).map((c) => c.says)).toContain("space/small in Size and type was changed by hand from 12 to 20");
  v.setValueForMode(mode, 12);
  v.description = "Ask Maria before you change this one.";
  expect((await plan(space({ value: 14, code: "14px" }))).map((c) => c.says)).toEqual(["space/3 in Size and type goes from 12 to 14", "space/3 in Size and type: description was changed by hand"]);
});

test("a variable's name follows the code each time it changes, not only the first", async () => {
  const v = await variable(SPACE);
  for (const name of ["space/small", "space/tiny", "space/3"]) {
    const was = v.name;
    expect(await again(space({ name }))).toContain(`${name} in Size and type: name goes from ${was} to ${name}`);
    expect(v.name).toBe(name);
  }
});

/** The kit where Title bar's slot End has another name. */
const slotCalled = (name: string, from = kit) => later((k) => {
  partOf(k, "title-bar").props[1].name = name;
  for (const l of allLayers(k)) {
    if (l.prop === "End") l.prop = name;
    if (l.slots?.End) l.slots = { Title: l.slots.Title, [name]: l.slots.End };
  }
}, from);

test("a slot the code calls something else is the same slot, and each copy holds what it held, once", async () => {
  const slot = () => drawn("nav").children[0].findOne((n: Any) => n.type === "SLOT" && ["End", "Actions"].includes(n.name));
  const mine = figma.createRectangle() as Any;
  mine.name = "My search box";
  slot().appendChild(mine);
  const had = names(slot());
  expect(await again(slotCalled("Actions"))).toEqual(["Title bar: its property End is called Actions now"]);
  expect([slot().name, names(slot()), mine.removed]).toEqual(["Actions", had, false]);
  expect(Object.keys(drawn("title-bar").componentPropertyDefinitions).map((p) => p.split("#")[0])).toEqual(expect.arrayContaining(["Title", "Actions"]));
  expect(await again(kit)).toEqual(["Title bar: its property Actions is called End now"]);
  expect([slot().name, names(slot())]).toEqual(["End", had]);
});

/** The kit where Chip's words have another name. */
const wordsCalled = (name: string) => later((k) => {
  partOf(k, "chip").props[0].name = name;
  for (const v of partOf(k, "chip").variants) v.tree.layers![0].prop = name;
  for (const l of allLayers(k)) if (l.of === "chip" && l.set) l.set = { [name]: l.set.Words };
});

test("a look that is out of its part when its slot gets another name goes back in under that name", async () => {
  const look = drawn("title-bar").children[0];
  page().appendChild(look);
  expect(await again(slotCalled("Actions"))).toContain("Title bar, Theme=Light: its place was changed by hand");
  const slots = look.findAll((n: Any) => n.type === "SLOT").map((n: Any) => n.componentPropertyReferences.slotContentId.split("#")[0]);
  expect([look.parent.name, slots]).toEqual(["Title bar", ["Title", "Actions"]]);
});

test("words the code calls something else are the same property, so copies keep the words a person typed", async () => {
  const chip = drawn("chip");
  const copy = chip.children[0].createInstance();
  page().appendChild(copy);
  const example = drawn("example/chip-step/light");
  for (const n of [copy, example]) n.setProperties({ [Object.keys(n.componentProperties).find((p) => p.startsWith("Words"))!]: "Our terms" });
  expect(await again(wordsCalled("Label"))).toEqual(["Chip: its property Words is called Label now"]);
  expect(Object.keys(chip.componentPropertyDefinitions).map((p) => p.split("#")[0])).toEqual(["Label", "Theme", "Fill"]);
  expect([wordsIn(copy), wordsIn(example)]).toEqual([["Our terms"], ["Our terms"]]);
});

/** The kit where the words of Chip, or of one look of it, are written in the code. */
const wordsFixed = (words: string, all = true) => later((k) => {
  const chip = partOf(k, "chip");
  for (const v of all ? chip.variants : chip.variants.slice(0, 1)) {
    const text = v.tree.layers![0];
    delete text.prop;
    text.words = words;
  }
  if (!all) return;
  chip.props = [];
  for (const l of allLayers(k)) if (l.of === "chip") delete l.set;
});

test("words that are a property no longer are the code's in every copy, and what goes with that is said", async () => {
  const chip = drawn("chip");
  const example = drawn("example/chip-step/light");
  const id = Object.keys(chip.componentPropertyDefinitions).find((p) => p.startsWith("Words"))!;
  example.setProperties({ [Object.keys(example.componentProperties).find((p) => p.startsWith("Words"))!]: "Typed" });
  const next = wordsFixed("Sent");
  const says = await again(next);
  expect(says).toContain("Chip: property goes from Words to nothing, and the words typed in copies go");
  expect(says).toContain("Chip, Theme=Light, Fill=Step, words: words go from Drafts the reply to Sent");
  expect(says).toContain("Chip: its property Words is no longer in the code. It stays until you delete it");
  expect([chip.children.map(wordsIn), wordsIn(example)]).toEqual([chip.children.map(() => ["Sent"]), ["Sent"]]);
  // It is only told what is left over, until someone deletes that.
  file.again();
  expect((await plan(next)).map((c) => c.says)).toEqual(["Chip: its property Words is no longer in the code. It stays until you delete it"]);
  chip.deleteComponentProperty(id);
  expect(await again(next)).toEqual([]);
  // And back.
  expect(await again(kit)).toContain("Chip: a property for its words, Words");
  expect([chip.children.map(wordsIn), wordsIn(example)]).toEqual([chip.children.map(() => ["Drafts the reply"]), ["Drafts the reply"]]);
});

test("one look's words that are a property no longer leave the others on it", async () => {
  const chip = drawn("chip");
  const says = await again(wordsFixed("Drafts the reply", false));
  expect(says).toEqual(["Chip, Theme=Light, Fill=Step, words: property goes from Words to nothing, and the words typed in copies go"]);
  expect(chip.children.map((look: Any) => Boolean(look.children[0].componentPropertyReferences?.characters))).toEqual(chip.children.map((_: Any, i: number) => i > 0));
  // Words a person put on it, that the code has as they are.
  const text = chip.children[0].children[0];
  text.componentPropertyReferences = { characters: Object.keys(chip.componentPropertyDefinitions).find((p) => p.startsWith("Words"))! };
  expect(await again(wordsFixed("Drafts the reply", false))).toEqual(["Chip, Theme=Light, Fill=Step, words: property was changed by hand from nothing to Words"]);
  // The code's own words, that it makes the property's again, are nobody's change. Words someone typed there are.
  await again(wordsFixed("Sent", false));
  expect(await again(kit)).toEqual(["Chip, Theme=Light, Fill=Step, words: property goes from nothing to Words"]);
  await again(wordsFixed("Sent", false));
  text.characters = "Typed";
  expect(await again(kit)).toEqual(['Chip, Theme=Light, Fill=Step, words: property was changed by hand from nothing to "Typed"']);
});

test("a property a person gave a name of their own keeps it, whatever the code calls it", async () => {
  const chip = drawn("chip");
  const id = Object.keys(chip.componentPropertyDefinitions).find((p) => p.startsWith("Words"))!;
  chip.editComponentProperty(id, { name: "Caption" });
  expect(await again(wordsCalled("Label"))).toEqual([]);
  await draw(wordsCalled("Label"));
  expect(Object.keys(chip.componentPropertyDefinitions).map((p) => p.split("#")[0])).toEqual(["Caption", "Theme", "Fill"]);
});

/** The kit with one part more, whose one layer is words, or a slot with words in it, under a property of one name. */
const tag = (kind: "TEXT" | "SLOT") => later((k) => {
  const chip = partOf(k, "chip");
  const words = structuredClone(chip.variants[0].tree.layers![0]);
  delete words.prop;
  const label: Layer = kind === "TEXT" ? { ...words, name: "label", prop: "Label" } : { name: "label", kind: "slot", prop: "Label", fields: {}, fills: [], layers: [{ ...words, name: "words", words: "Save" }] };
  const variants = ["Light", "Dark"].map((Theme) => ({ look: { Theme }, size: { width: 60, height: 24 }, texts: 1, picture: `pictures/tag-${Theme}.png`, tree: { name: "tag", kind: "frame" as const, fields: {}, fills: [], layers: [structuredClone(label)] } }));
  k.components.push({ ...structuredClone(chip), key: "tag", name: "Tag", props: [kind === "TEXT" ? { name: "Label", kind, default: "Save" } : { name: "Label", kind, offers: ["chip"] }], variants });
});
const properties = (n: Any) => Object.entries(n.componentPropertyDefinitions as Any).filter(([, d]: Any) => d.type !== "VARIANT").map(([p, d]: Any) => `${p.split("#")[0]} ${d.type}`);

test("words the code makes a slot, or a slot it makes words, are another property of that name, and what goes with the old one is said first", async () => {
  await draw(tag("SLOT"));
  const copy = drawn("tag").children[0].createInstance();
  page().appendChild(copy);
  copy.findOne((n: Any) => n.type === "SLOT").appendChild(figma.createRectangle());
  expect(await again(tag("TEXT"))).toEqual(expect.arrayContaining(["Tag: its property Label is words now, and what copies hold in it goes", "Tag, Theme=Light, label is now text"]));
  expect([properties(drawn("tag")), wordsIn(copy), copy.findAll((n: Any) => n.type === "SLOT")]).toEqual([["Label TEXT"], ["Save"], []]);
  copy.setProperties({ [Object.keys(copy.componentProperties).find((p) => p.startsWith("Label"))!]: "Our terms" });
  drawn("tag").children[0].children[0].fills = [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }];
  expect(await again(tag("SLOT"))).toEqual(expect.arrayContaining(["Tag: its property Label takes anything now, and the words typed in copies go", "Tag, Theme=Light, label is now a slot", expect.stringMatching(/^Tag, Theme=Light, label: fill was changed by hand from .* to #ff0000$/)]));
  expect([properties(drawn("tag")), names(copy.findOne((n: Any) => n.type === "SLOT")), wordsIn(copy)]).toEqual([["Label SLOT"], ["words"], ["Save"]]);
});

test("a property of a person's own isn't taken for the code's new one", async () => {
  const chip = drawn("chip");
  const theirs = chip.addComponentProperty("Mine", "TEXT", "Mine");
  for (const look of chip.children) look.children[0].componentPropertyReferences = { characters: theirs };
  await draw(wordsCalled("Label"));
  expect(Object.keys(chip.componentPropertyDefinitions).map((p) => p.split("#")[0]).sort()).toEqual(["Fill", "Label", "Mine", "Theme", "Words"]);
});

// The looks of a part.
const each = (k: Kit, to: (look: Record<string, string>, c: Component) => void) => {
  for (const v of partOf(k, "chip").variants) to(v.look, partOf(k, "chip"));
  for (const l of allLayers(k)) if (l.of === "chip") to(l.look!, partOf(k, "chip"));
};
/** Chip in two sizes: the one it has, and a taller one, which comes first in the code. */
const sized = later((k) => {
  each(k, (look) => void (look.Size = "Small"));
  const { variants } = partOf(k, "chip");
  const large = variants.map((v) => ({ ...structuredClone(v), look: { ...v.look, Size: "Large" }, size: { ...v.size, height: v.size.height + 20 } }));
  for (const v of large) v.tree.fields.height = { value: v.size.height, plain: `height: ${v.size.height}px` };
  variants.unshift(...large);
});
/** Chip without its fills: one look for each theme. */
const plainer = later((k) => {
  const chip = partOf(k, "chip");
  chip.variants = chip.variants.filter((v) => v.look.Fill === "Step");
  k.examples = k.examples.filter((e) => e.tree.of !== "chip" || e.tree.look!.Fill === "Step");
  each(k, (look) => void delete look.Fill);
});

test("looks that get one more property in the code go on as those they are most like, and so do their copies", async () => {
  const chip = drawn("chip");
  const had = [...chip.children];
  const copy = had[1].createInstance();
  page().appendChild(copy);
  const said = await again(sized);
  expect(said.filter((s) => s.includes("is called"))).toEqual(partOf(kit, "chip").variants.map((v) => `Chip, ${lookName(v.look)} is called ${lookName({ ...v.look, Size: "Small" })} now`));
  expect(said.filter((s) => /no longer|by hand|look goes/.test(s))).toEqual([]);
  expect(chip.children.slice(0, 8)).toEqual(had);
  expect(names(chip)).toEqual([...partOf(sized, "chip").variants.slice(8), ...partOf(sized, "chip").variants.slice(0, 8)].map((v) => lookName(v.look)));
  expect([(await copy.getMainComponentAsync()).name, (await drawn("example/chip-step/light").getMainComponentAsync()).id]).toEqual(["Theme=Light, Fill=Person, Size=Small", had[0].id]);
  // And back: the small ones are those that go on.
  const back = await again(kit);
  expect(chip.children.slice(0, 8)).toEqual(had);
  expect(names(chip).slice(0, 8)).toEqual(partOf(kit, "chip").variants.map((v) => lookName(v.look)));
  expect(back.filter((s) => s.includes("no longer"))).toHaveLength(8);
  expect(new Set(names(chip)).size).toBe(16);
});

test("looks that lose a property in the code: one goes on, and the rest stay, under names Figma can read", async () => {
  const chip = drawn("chip");
  const had = [...chip.children];
  await again(plainer);
  expect(names(chip)).toEqual(["Theme=Light", ...["Person", "Focus", "Outcome"].map((f) => `Theme=Light (was ${f})`), "Theme=Dark", ...["Person", "Focus", "Outcome"].map((f) => `Theme=Dark (was ${f})`)]);
  expect((await drawn("example/chip-step/dark").getMainComponentAsync()).id).toBe(had[4].id);
  await again(kit);
  expect([...chip.children]).toEqual(had);
  expect(names(chip)).toEqual(partOf(kit, "chip").variants.map((v) => lookName(v.look)));
});

test("what a person did in a look that goes on is said, and a look of their own gets a name that fits", async () => {
  const chip = drawn("chip");
  const mine = twice(chip.children[0]);
  mine.name = "Theme=Light, Fill=Warning";
  chip.children[2].opacity = 0.5;
  const said = await again(sized);
  expect(said).toContain("Chip, Theme=Light, Fill=Warning is called Theme=Light, Fill=Warning, Size=Small now");
  expect(said).toContain("Chip, Theme=Light, Fill=Person, Size=Small: opacity was changed by hand from 1 to 0.5");
  expect([mine.removed, mine.name]).toEqual([false, "Theme=Light, Fill=Warning, Size=Small"]);
});

test("a property that a person gave every look stays theirs, and new looks in the code have it too", async () => {
  const chip = drawn("chip");
  for (const look of chip.children) look.name += ", Mood=Calm";
  expect(await again(kit)).toEqual([]);
  await again(sized);
  expect(names(chip)).toHaveLength(16);
  expect(names(chip).every((n) => n.endsWith(", Mood=Calm"))).toBe(true);
  expect(names(chip)[0]).toBe("Theme=Light, Fill=Step, Size=Small, Mood=Calm");
  await again(kit);
  expect(names(chip).slice(0, 2)).toEqual(["Theme=Light, Fill=Step, Mood=Calm", "Theme=Light, Fill=Person, Mood=Calm"]);
});

test("a look a person gave the name the code gives it later is that look", async () => {
  const human = later((k) => each(k, (look) => void (look.Fill === "Person" && (look.Fill = "Human"))));
  const chip = drawn("chip");
  const had = [...chip.children];
  for (const look of had) look.name = look.name.replace("Person", "Human");
  expect((await again(human)).filter((s) => !s.includes("the name of"))).toEqual([]);
  expect([...chip.children]).toEqual(had);
});

test("a look of a person's own with the name of a new one in the code: Draw asks before it writes anything", async () => {
  const warned = later((k) => {
    const { variants } = partOf(k, "chip");
    variants.push(...variants.filter((v) => v.look.Fill === "Step").map((v) => ({ ...structuredClone(v), look: { ...v.look, Fill: "Warning" } })));
  });
  const chip = drawn("chip");
  const mine = twice(chip.children[0]);
  mine.name = "Theme=Light, Fill=Warning";
  const count = page().findAll().length;
  file.again();
  await expect(plan(warned)).rejects.toThrow("Chip has a look named Theme=Light, Fill=Warning already, and the code has a new one of that name. Give yours another name, or take it out, and choose the kit again. Nothing was drawn.");
  file.again();
  await expect(draw(warned)).rejects.toThrow("Nothing was drawn");
  expect(page().findAll()).toHaveLength(count);
  mine.name = "Theme=Light, Fill=Mine";
  await again(warned);
  expect([mine.removed, mine.name]).toEqual([false, "Theme=Light, Fill=Mine"]);
});
