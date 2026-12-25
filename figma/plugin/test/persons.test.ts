// What a person does to the drawing between two Draws: theirs stays and is named, ours is found again wherever it is,
// and nothing is drawn twice. Each second Draw is the plugin started anew, as it is in Figma.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { lookName, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { compareSizes } from "../src/compare.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const FONTS = ["Inter Regular", "Inter Bold", "JetBrains Mono Regular", "JetBrains Mono Bold"];
let file: ReturnType<typeof standIn>;
const page = () => figma.root.children[0] as Any;
const drawn = (key: string): Any => page().findOne((n: Any) => keyOf(n) === key);
const every = (key: string): Any[] => figma.root.children.flatMap((p) => (p as Any).findAll((n: Any) => keyOf(n) === key));
const variable = async (key: string) => (await figma.variables.getLocalVariablesAsync()).find((v) => keyOf(v) === key) as Any;
const later = (change: (k: Kit) => void) => {
  const next = structuredClone(kit);
  change(next);
  return next;
};
const treeOf = (k: Kit, part: string, look = 0): Layer => k.components.find((c) => c.key === part)!.variants[look].tree;
const again = async (k = kit) => {
  file.again();
  const said = (await plan(k)).map((c) => c.says);
  file.again();
  const wrong = (await check(k)).unexplained;
  file.again();
  // What a person says yes to is what is done, all of it, and Check finds something wrong whenever there is something to do.
  expect((await draw(k)).map((c) => c.says)).toEqual(said);
  if (said.length) expect(wrong).not.toEqual([]);
  file.again();
  expect((await plan(k)).filter((c) => c.what !== "gone")).toEqual([]);
  return said;
};
/** What the Foundations showed of a token stays, as everything the code no longer has does. */
const left = (said: string[]) => said.filter((s) => !/^Foundations: .* is no longer in the code/.test(s));
const named = async (k = kit) => (await check(k)).unexplained.map((f) => `${f.layer}: ${f.reason}`);
const CHIP = `chip/${lookName(kit.components.find((c) => c.key === "chip")!.variants[0].look)}`;
const slotOf = (nav: Any) => nav.findAll((n: Any) => n.type === "SLOT" && n.children.length > 1)[0];

beforeEach(async () => {
  file = standIn({ fonts: [...FONTS, "Comic Neue Regular"] });
  (globalThis as Any).figma = file.figma;
  await draw(kit);
});

test("words taken off their part's property are named, tied again, and no longer a layer's own", async () => {
  const words = drawn(CHIP).children[0];
  const tied = words.componentPropertyReferences;
  words.componentPropertyReferences = {};
  await figma.loadFontAsync(words.fontName);
  words.characters = "Mine";
  expect(await named()).toEqual(["Chip, Theme=Light, Fill=Step, words: the code has Words"]);
  expect(await again()).toEqual(['Chip, Theme=Light, Fill=Step, words: property was changed by hand from Words to "Mine"']);
  expect([words.componentPropertyReferences, words.characters]).toEqual([tied, "Drafts the reply"]);
  expect(await again()).toEqual([]);
});

test("a property someone deleted is said once, and made again for every look", async () => {
  const chip = drawn("chip");
  const id = () => Object.keys(chip.componentPropertyDefinitions).find((p) => p.startsWith("Words#"))!;
  chip.deleteComponentProperty(id());
  expect(await named()).toEqual(["Chip: the code has Words"]);
  expect(await again()).toEqual(["Chip: its property Words was deleted by hand"]);
  expect(chip.children.map((look: Any) => look.children[0].componentPropertyReferences.characters)).toEqual(chip.children.map(id));
  // Its copies had their words from the one that was deleted.
  for (const e of kit.examples.filter((x) => x.key.startsWith("example/chip"))) expect(drawn(e.key).children[0].characters, e.key).toBe(Object.values(e.tree.set!)[0]);
  expect(await again()).toEqual([]);
});

test("a look someone deleted is made again, and its copies copy it again: no more than that is said", async () => {
  const gone = async (part: string, look: string) => {
    drawn(part).children.find((n: Any) => n.name === look).remove();
    const said = await again();
    expect((await compareSizes(kit)).every((c) => c.ok)).toBe(true);
    return said;
  };
  expect(await gone("path-title", "Theme=Dark")).toEqual(["Path title, Theme=Dark", "Nav, Theme=Dark, title-bar, path-title: look was changed by hand from path-title/Theme=Dark to one that was deleted"]);
  expect(await gone("title-bar", "Theme=Light")).toEqual(["Title bar, Theme=Light", "Nav, Theme=Light, title-bar: look was changed by hand from title-bar/Theme=Light to one that was deleted"]);
});

/** Types words of a person's own in a copy, by its property. */
const typeIn = (copy: Any, words: string, prop = "Words") => copy.setProperties({ [Object.keys(copy.componentProperties).find((p) => p.startsWith(`${prop}#`))!]: words });

test("what someone typed in an example stays there when they delete the look it shows, or the whole part", async () => {
  const said = (key: string) => drawn(key).children[0].characters;
  typeIn(drawn("example/chip-step/light"), "Mine");
  drawn("chip").children[0].remove();
  await again();
  expect(said("example/chip-step/light")).toBe("Mine");
  drawn("chip").remove();
  await again();
  expect(["example/chip-step/light", "example/chip-step/dark", "example/chip-focus/light"].map(said)).toEqual(["Mine", "Drafts the reply", "Checks the facts"]);
  expect(await again()).toEqual([]);
});

test("words typed in a copy whose part someone deleted are said before the code's go over them", async () => {
  const copy = () => drawn("nav-links/Theme=Light").children[0].children[1];
  typeIn(copy(), "Mine");
  drawn("nav-link").remove();
  expect(await named()).toContain("Nav links, Theme=Light, links, work link: the code has Work");
  expect(await again()).toContain("Nav links, Theme=Light, links, work link: Words was changed by hand from Work to Mine");
  expect(copy().children[0].characters).toBe("Work");
  expect(await again()).toEqual([]);
});

test("words typed in a copy where the code leaves them to its part are said and put back, and in an example they stay", async () => {
  const next = later((k) => void k.examples.push({ key: "example/path/light", name: "Path title", theme: "Light", tree: { name: "Path title", kind: "copy", fields: {}, of: "path-title", look: { Theme: "Light" } } }));
  await again(next);
  const copy = () => drawn("nav/Theme=Light").findOne((n: Any) => n.type === "INSTANCE" && n.name === "path-title");
  const status = () => [copy(), drawn("example/path/light")].map((n) => (Object.entries(n.componentProperties).find(([p]) => p.startsWith("Status#"))![1] as Any).value);
  const type = () => {
    typeIn(copy(), "Mine", "Status");
    typeIn(drawn("example/path/light"), "Theirs", "Status");
  };
  type();
  expect(await named(next)).toEqual(["Nav, Theme=Light, title-bar, path-title: the code has  — zsh"]);
  expect(await again(next)).toEqual(["Nav, Theme=Light, title-bar, path-title: Status was changed by hand from  — zsh to Mine"]);
  expect(status()).toEqual([" — zsh", "Theirs"]);
  // The part's new first words reach them too, which is said of the part.
  const other = structuredClone(next);
  other.components.find((c) => c.key === "path-title")!.props.find((p) => p.name === "Status")!.default = " — bash";
  expect(await again(other)).toEqual(["Path title: Status: what it starts with goes from  — zsh to  — bash"]);
  expect(status()).toEqual([" — bash", "Theirs"]);
  type();
  drawn("path-title").remove();
  expect(await again(other)).toContain("Nav, Theme=Light, title-bar, path-title: Status was changed by hand from  — bash to Mine");
  expect(status()).toEqual([" — bash", "Theirs"]);
});

test("a copy someone swapped for a part of their own that has two looks alike stops nothing", async () => {
  const mine = [figma.createComponent(), figma.createComponent()];
  for (const m of mine) m.name = "Size=Small";
  figma.combineAsVariants(mine, figma.currentPage);
  const copy = drawn("nav-links/Theme=Light").children[0].children[1];
  copy.swapComponent(mine[0]);
  expect(await again()).toEqual(["Nav links, Theme=Light, links, work link: look was changed by hand from nav-link/Theme=Light, State=Rest to a part the code doesn't have"]);
  expect(copy.children[0].characters).toBe("Work");
  expect(await again()).toEqual([]);
});

test("Check names a look and a whole part that someone deleted", async () => {
  drawn("link").children[1].remove();
  drawn("theme-switch").remove();
  const wrong = (await check(kit)).unexplained.filter((f) => f.field === "layer");
  expect(wrong).toEqual([
    { layer: "Link, Theme=Light, State=Hover", field: "layer", value: "not there", reason: "the code has it" },
    { layer: "Theme switch", field: "layer", value: "not there", reason: "the code has it" },
  ]);
  await again();
  expect(await named()).toEqual([]);
});

test("a layer moved out of its slot is out of its place, not out of the code", async () => {
  const look = drawn("nav-links").children[1];
  look.appendChild(look.children[0].children[0]);
  expect(await named()).toEqual(["Nav links, Theme=Dark, links, notes link: the code has it in Nav links, Theme=Dark, links"]);
  expect(await again()).toEqual(["Nav links, Theme=Dark, links, notes link: its place was changed by hand"]);
});

test("a drawing changed by hand is named in words, not in its markup", async () => {
  drawn("theme-switch").children[0].children[0].children[0].remove();
  expect((await check(kit)).unexplained).toEqual([{ layer: "Theme switch, Theme=Light, State=Rest, moon", field: "drawing", value: "not the code's", reason: "the code has another" }]);
  expect(await again()).toEqual(["Theme switch, Theme=Light, State=Rest, moon: drawing was changed by hand"]);
});

test("a slot inside a box of its part is drawn there, filled in copies, and found again", async () => {
  const next = later((k) => {
    const part = k.components.find((c) => c.key === "nav-links")!;
    for (const v of part.variants) v.tree.layers = [{ name: "box", kind: "frame", fields: { layoutMode: { value: "VERTICAL", plain: "layout" } }, layers: v.tree.layers }];
  });
  file = standIn({ fonts: FONTS });
  (globalThis as Any).figma = file.figma;
  await draw(next);
  const part = drawn("nav-links");
  const slots = part.findAll((n: Any) => n.type === "SLOT");
  expect(slots.map((n: Any) => [n.parent.name, n.componentPropertyReferences.slotContentId.split("#")[0], n.children.length])).toEqual(part.children.map(() => ["box", "Links", 4]));
  expect(Object.values(part.componentPropertyDefinitions).filter((d: Any) => d.type === "SLOT")).toHaveLength(1);
  const nav = drawn(`nav/${lookName(kit.components.find((c) => c.key === "nav")!.variants[0].look)}`);
  expect(nav.findAll((n: Any) => n.type === "SLOT" && n.name === "Links").map((n: Any) => n.children.length)).toEqual([4]);
  expect(await again(next)).toEqual([]);
});

test.each(["The first one", "Theme=Light", "Theme=Light, Fill=Step, Size=Big"])("a look someone named %s, which Figma can't read, stops the plugin with what to do", async (name) => {
  drawn("chip").children[0].name = name;
  for (const f of [plan, check, draw]) await expect(f(kit)).rejects.toThrow(`Chip has a look named ${name}, and Figma can't read such a part. Call it Theme=Light, Fill=Step, as it was, and choose the kit again. Nothing was drawn.`);
});

test("a look of a person's own that says too little is the one to put right, not ours", async () => {
  const own = figma.createComponent();
  own.name = "Theme=Light";
  drawn("chip").insertChild(0, own);
  await expect(plan(kit)).rejects.toThrow("Chip has a look named Theme=Light, and Figma can't read such a part. Call it something like Theme=Light, Fill=Step, and choose the kit again.");
});

test("a property someone gave every look is theirs, and stops nothing", async () => {
  for (const look of drawn("chip").children) look.name += ", Size=Big";
  expect(await again()).toEqual([]);
});

test("a slot's property someone deleted is said once, and made again in every look with what the slots held", async () => {
  const bar = drawn("title-bar");
  const slots = (n: Any) => n.findAll((c: Any) => c.type === "SLOT").map((c: Any) => [c.name, c.children.map((h: Any) => h.name)]);
  const own = figma.createRectangle();
  own.name = "Mine";
  bar.children[0].findOne((n: Any) => n.name === "End").appendChild(own);
  const nav = drawn(`nav/${lookName(kit.components.find((c) => c.key === "nav")!.variants[0].look)}`);
  const [was, copied] = [bar.children.map(slots), slots(nav)];
  const ids = () => Object.entries(bar.componentPropertyDefinitions as Any).flatMap(([id, d]: Any) => (d.type === "SLOT" ? [id] : []));
  for (const id of ids()) bar.deleteComponentProperty(id);
  // What its copies held there went with it, and comes back.
  const back = ["Light", "Dark"].flatMap((t) => ["path-title", "nav-links", "theme-switch"].map((n) => `Nav, Theme=${t}, title-bar, ${n}`));
  expect((await named()).filter((s) => !/Mine/.test(s))).toEqual(["Title bar: the code has Title", "Title bar: the code has End", ...back.map((s) => `${s}: the code has it`)]);
  expect(await again()).toEqual(["Title bar: its property Title was deleted by hand", "Title bar: its property End was deleted by hand", ...back]);
  expect([bar.children.map(slots), slots(nav), ids().map((id) => id.split("#")[0])]).toEqual([was, copied, ["Title", "End"]]);
  for (const look of bar.children) expect(look.findAll((n: Any) => n.type === "SLOT").map((n: Any) => n.componentPropertyReferences.slotContentId)).toEqual(ids());
  expect(await again()).toEqual([]);
});

test("a property new in the code is said once, whatever looks come with it", async () => {
  const before = later((k) => {
    const part = k.components.find((c) => c.key === "title-text")!;
    part.props = [];
    for (const v of part.variants) delete v.tree.layers![0].prop;
    const chip = k.components.find((c) => c.key === "chip")!;
    chip.variants = chip.variants.slice(2);
    k.examples = [];
  });
  file = standIn({ fonts: FONTS });
  (globalThis as Any).figma = file.figma;
  await draw(before);
  const said = await again();
  expect(said.filter((s) => /^(Title text|Chip)/.test(s))).toEqual(["Chip, Theme=Light, Fill=Step", "Chip, Theme=Light, Fill=Person", "Chip: the name of Theme=Light, Fill=Step", "Chip: the name of Theme=Light, Fill=Person", "Title text: a property for its words, Words"]);
  expect(await again()).toEqual([]);
});

test("a part moved to another page is found there, and drawn on from there", async () => {
  const other = figma.createPage() as Any;
  await other.loadAsync();
  const chip = drawn("chip");
  other.appendChild(chip);
  expect(await again()).toEqual([]);
  expect(every("chip")).toEqual([chip]);
  expect((await compareSizes(kit)).every((c) => c.ok)).toBe(true);
  // Whichever page is open, new things go where the sections are.
  await figma.setCurrentPageAsync(other);
  drawn("lights").remove();
  await again();
  expect([every("lights").length, page().findAll().includes(drawn("lights")), other.children]).toEqual([1, true, [chip]]);
});

test("sections a person has moved stay where they are; one that grows moves only those in its way, right or down", async () => {
  const at = (name: string) => drawn(`section/${name}`);
  const names = ["Foundations", "Atoms", "Molecules", "Organisms", "Examples"];
  const places = () => names.map((n) => [Math.round(at(n).x), Math.round(at(n).y)]);
  // Examples first, Molecules under Atoms, Organisms far to the left.
  Object.assign(at("Examples"), { x: -3000, y: -2000 });
  Object.assign(at("Molecules"), { x: at("Atoms").x, y: at("Atoms").height + 40 });
  Object.assign(at("Organisms"), { x: -9000, y: 700 });
  const before = places();
  const space = later((k) => void Object.assign(k.variables.find((v) => v.key === "Size and type/space/3")!, { value: 13 }));
  await again(space);
  expect(places()).toEqual(before);
  // More looks of Link: Atoms is wider and taller.
  const more = later((k) => {
    const link = k.components.find((c) => c.key === "link")!;
    for (const v of [...link.variants]) link.variants.push({ ...structuredClone(v), look: { ...v.look, State: `${v.look.State} again` } });
    for (const v of link.variants) v.tree.fields.height = { value: 400, plain: "height: 400px" };
  });
  await again(more);
  const [foundations, atoms, molecules, organisms, examples] = places();
  expect([foundations, atoms, organisms, examples]).toEqual([before[0], before[1], before[3], before[4]]);
  // It was 40 under Atoms, and still is.
  expect(molecules).toEqual([before[2][0], Math.round(at("Atoms").height) + 40]);
});

test("a part put in a frame, and a copy of it taken apart beside it, are told from one another", async () => {
  const chip = drawn("chip");
  const apart = figma.createFrame() as Any;
  apart.setSharedPluginData("tasos_ds", "key", "chip");
  page().insertChild(0, apart);
  const frame = figma.createFrame() as Any;
  chip.parent.appendChild(frame);
  frame.appendChild(chip);
  expect(await again()).toEqual([]);
  expect([chip.removed, every("chip").length, chip.parent]).toEqual([false, 2, frame]);
});

test("a layer put in a frame inside its part goes back to its place, and the frame stays", async () => {
  const chip = drawn(CHIP);
  const words = chip.children.find((n: Any) => n.type === "TEXT");
  const frame = figma.createFrame() as Any;
  chip.appendChild(frame);
  frame.appendChild(words);
  expect(await again()).toEqual([expect.stringMatching(/^Chip, .*words: its place was changed by hand$/)]);
  expect([words.removed, words.parent, frame.parent]).toEqual([false, chip, chip]);
  expect(chip.findAll((n: Any) => n.type === "TEXT")).toEqual([words]);
  expect(await named()).toEqual([expect.stringMatching(/Frame: the code doesn't have it/)]);
});

test("what a person adds to a slot stays: a link made twice, a fresh copy, a plain layer. Check names each", async () => {
  const slot = slotOf(drawn("nav").children[0]);
  const count = slot.children.length;
  slot.children[0].double();
  slot.appendChild((drawn("link").children[0] as Any).createInstance());
  const plain = figma.createRectangle() as Any;
  plain.name = "Mine";
  slot.appendChild(plain);
  expect(await again()).toEqual([]);
  expect(slotOf(drawn("nav").children[0]).children).toHaveLength(count + 3);
  const said = await named();
  expect(said).toHaveLength(3);
  expect(said.every((s) => /^Nav, .*the code doesn't have it$/.test(s))).toBe(true);
});

test("our own links put in another order go back to it, round what a person added", async () => {
  const slot = () => slotOf(drawn("nav").children[0]);
  const order = slot().children.map(keyOf);
  const plain = figma.createRectangle() as Any;
  slot().appendChild(plain);
  slot().appendChild(slot().children[0]);
  expect(await again()).toHaveLength(1);
  expect(slot().children.filter((n: Any) => n !== plain).map(keyOf)).toEqual(order);
  expect(slot().children).toContain(plain);
  expect(await again()).toEqual([]);
});

test("a layer made twice in a part is one of ours and one of theirs", async () => {
  const words = drawn(CHIP).children.find((n: Any) => n.type === "TEXT");
  const twin = words.double();
  expect(await again()).toEqual([]);
  expect([words.removed, twin.removed]).toEqual([false, false]);
  expect(await named()).toEqual([expect.stringMatching(/^Chip, .*the code doesn't have it/)]);
});

test("a look made twice stops the plugin with what to do: Figma can't read such a part", async () => {
  drawn(CHIP).double();
  file.again();
  await expect(plan(kit)).rejects.toThrow(/Chip has two looks with the same name.*Take one out/);
});

test("a layer that becomes another kind is made again in its place", async () => {
  const text = treeOf(kit, "chip").layers!.find((l) => l.kind === "text")!;
  const next = later((k) => {
    const layers = treeOf(k, "lights").layers!;
    layers[0] = { ...structuredClone(text), prop: undefined, name: layers[0].name, words: "x" };
    delete layers[0].prop;
  });
  const key = `lights/${lookName(kit.components.find((c) => c.key === "lights")!.variants[0].look)}`;
  const old = drawn(key).children[0];
  expect(await again(next)).toEqual([expect.stringMatching(/^Lights, .* is now text/)]);
  expect([old.removed, drawn(key).children[0].type, drawn(key).children[0].characters]).toEqual([true, "TEXT", "x"]);
  expect(await again(next)).toEqual([]);
  // And back, words and all.
  await again();
  expect(drawn(key).children[0].type).toBe(old.type);
  expect(await again()).toEqual([]);
});

test("a layer that becomes another kind stays when it holds something of a person's", async () => {
  const badge = (layer: (k: Kit) => Layer) => later((k) => void treeOf(k, "chip").layers!.push(layer(k)));
  const words = (k: Kit): Layer => ({ name: "badge", kind: "text", fields: {}, words: "x", style: k.textStyles[0].key, fills: [] });
  await draw(badge((k) => ({ name: "badge", kind: "frame", fields: {}, fills: [], strokes: [], layers: [{ ...words(k), name: "inside" }] })));
  const next = badge(words);
  const look = drawn(CHIP);
  const old = look.children[1];
  const plain = figma.createRectangle() as Any;
  old.appendChild(plain);
  expect((await again(next)).join()).toMatch(/is now text.*holds something of yours, so it stays/);
  expect([old.removed, plain.removed, look.children[1].type]).toEqual([false, false, "TEXT"]);
  expect(await again(next)).toEqual([]);
});

test("words put in another font by hand are put right; in one this computer lacks, nothing is touched", async () => {
  const words = drawn(CHIP).children.find((n: Any) => n.type === "TEXT");
  await figma.loadFontAsync({ family: "Comic Neue", style: "Regular" });
  words.fontName = { family: "Comic Neue", style: "Regular" };
  words.textAlignHorizontal = "RIGHT";
  expect((await again()).length).toBeGreaterThan(0);
  expect([words.fontName.family, await again()]).toEqual(["JetBrains Mono", []]);

  words._raw.fontName = { family: "Lost Sans", style: "Regular" };
  const space = later((k) => void Object.assign(k.variables.find((v) => v.key === "Size and type/space/3")!, { value: 14 }));
  file.again();
  await expect(draw(space)).rejects.toThrow(/Lost Sans.*Nothing was drawn/);
  expect(Object.values((await variable("Size and type/space/3")).valuesByMode)).toEqual([12]);
});

test("a token that becomes another kind is a new variable, and the old one stays under a name that says so", async () => {
  const key = "Size and type/space/3";
  const next = later((k) => {
    Object.assign(k.variables.find((v) => v.key === key)!, { type: "STRING", value: "small", code: "small", scopes: [] });
    const plainly = (l: Any) => {
      for (const [f, v] of Object.entries(l.fields) as Any) if (v.tie === key) l.fields[f] = { value: v.value, plain: "padding" };
      [...(l.layers ?? []), ...Object.values(l.slots ?? {}).flat()].forEach(plainly);
    };
    for (const c of k.components) for (const v of c.variants) plainly(v.tree);
  });
  const old = await variable(key);
  expect((await again(next))[0]).toMatch(/^space\/3 in Size and type is now words/);
  expect([old.name, keyOf(old), (await variable(key)).resolvedType]).toEqual(["space/3 (was a number)", "", "STRING"]);
  expect(left(await again(next))).toEqual([]);
});

test("two tokens whose names change places, and one whose name a person's variable has, are all renamed", async () => {
  const [a, b, c] = ["space/3", "space/4", "space/6"].map((n) => `Size and type/${n}`);
  const [first, second, third] = [await variable(a), await variable(b), await variable(c)];
  const collection = (await figma.variables.getLocalVariableCollectionsAsync()).find((x) => x.name === "Size and type")!;
  const mine = figma.variables.createVariable("room/6", collection, "FLOAT");
  const next = later((k) => {
    const name = (key: string, to: string) => void (k.variables.find((v) => v.key === key)!.name = to);
    name(a, "space/4");
    name(b, "space/3");
    name(c, "room/6");
  });
  await again(next);
  expect([first.name, second.name, mine.name, third.name]).toEqual(["space/4", "space/3", "room/6", "room/6-"]);
  expect(left(await again(next))).toEqual([]);
});

test("a layer hidden by hand is shown again in a part, and is no reason for a second", async () => {
  const words = drawn(CHIP).children.find((n: Any) => n.type === "TEXT");
  words.visible = false;
  const slot = drawn("title-bar").children[0].children.find((n: Any) => n.type === "SLOT");
  slot.visible = false;
  // As the plugin's window starts it.
  figma.skipInvisibleInstanceChildren = false;
  const said = await again();
  expect(said).toHaveLength(2);
  expect(said[0]).toMatch(/hidden/);
  expect([words.visible, slot.visible, await again()]).toEqual([true, true, []]);
  // On the page itself, a person may hide what they like.
  drawn("chip/heading").visible = false;
  expect([await again(), drawn("chip/heading").visible]).toEqual([[], false]);
});

test("a colour hidden by hand is said and shown again, in a part and round it", async () => {
  const hide = (n: Any) => void (n.fills = n.fills.map((p: Any) => ({ ...p, visible: false })));
  const [words, ground, section] = [drawn(CHIP).children.find((n: Any) => n.type === "TEXT"), drawn("chip/ground/Light"), drawn("section/Atoms")];
  [words, ground, section].forEach(hide);
  const said = await again();
  expect(said).toHaveLength(3);
  expect(said.every((s) => / was changed by hand from .* to nothing$/.test(s))).toBe(true);
  expect([words, ground, section].map((n) => n.fills.map((p: Any) => p.visible))).toEqual([[true], [true], [true]]);
  expect(await again()).toEqual([]);
});

test("the plugin sees layers hidden inside copies", () => {
  expect(readFileSync(new URL("../src/main.ts", import.meta.url), "utf8")).not.toMatch(/skipInvisibleInstanceChildren = true/);
});

test("a copied file's slots still offer the first file's parts: that isn't called a change by hand, and Draw points them at its own", async () => {
  // Figma gives every part of an imported file a new key, and leaves the old ones in the slots.
  const bar = drawn("title-bar");
  const [id] = Object.entries(bar.componentPropertyDefinitions as Any).find(([k, d]: Any) => d.type === "SLOT" && k.startsWith("Title#"))! as [string, Any];
  const offered = () => bar.componentPropertyDefinitions[id].preferredValues.map((v: Any) => v.key);
  const own = offered();
  bar.editComponentProperty(id, { preferredValues: own.map((_: string, i: number) => ({ type: "COMPONENT_SET", key: `key-of-another-file-${i}` })) });
  expect(await again()).toEqual(["Title bar: Title: what Title offers points at parts that aren't in this file, as in a copied one"]);
  expect(offered()).toEqual(own);
  expect(await again()).toEqual([]);
  // A person's own part offered in place of ours is theirs, wherever in the file it is, and said so.
  const look = figma.createComponent();
  const theirs = figma.combineAsVariants([look], page()) as Any;
  bar.editComponentProperty(id, { preferredValues: [{ type: "COMPONENT_SET", key: theirs.key }] });
  expect((await again())[0]).toMatch(/what Title offers was changed by hand/);
  // One taken out by a person is still theirs, and said so.
  bar.editComponentProperty(id, { preferredValues: [{ type: "COMPONENT_SET", key: own[0] }] });
  expect((await again())[0]).toMatch(/what Title offers was changed by hand/);
});

test("words that are cut short, resized by hand, are as wide as they are again, and that is said", async () => {
  const words = drawn("title-text").children[1].children[0];
  const size = [words.width, words.height];
  // By its side, and by its corner: Figma then drops the number of lines.
  for (const [height, says] of [[size[1], ["resizing was changed by hand from auto width to auto height"]], [size[1] + 9, ["resizing was changed by hand from auto width to fixed size", "max lines were changed by hand from 1 to nothing"]]] as const) {
    await figma.loadFontAsync(words.fontName);
    words.resize(55, height);
    file.again();
    expect((await plan(kit)).map((c) => `${c.what}: ${c.says}`)).toEqual(says.map((s) => `by hand: Title text, Theme=Dark, words: ${s}`));
    file.again();
    await draw(kit);
    expect([words.width, words.height, words.textTruncation, words.maxLines]).toEqual([...size, "ENDING", 1]);
  }
});
