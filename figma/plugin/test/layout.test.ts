// Where things stand on the page when a file is drawn again: as in a new file, but for what a person has moved. Nothing
// is laid over anything, and nobody's arrangement is put back because the code has one thing more.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { checkKit, type Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Box = { x: number; y: number; width: number; height: number };
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
let file: ReturnType<typeof standIn>;
const page = (): Any => figma.root.children[0];
const one = (key: string): Any => figma.root.children.map((p) => (p as Any).findOne((n: Any) => keyOf(n) === key)).find(Boolean);
const starting = (start: string): Any[] => page().findAll((n: Any) => keyOf(n).startsWith(start) && ["SECTION", "PAGE", "FRAME"].includes(n.parent.type));
const later = (change: (k: Kit) => void, from = kit) => {
  const next = structuredClone(from);
  change(next);
  expect(checkKit(next)).toEqual([]);
  return next;
};
const partOf = (k: Kit, key: string) => k.components.find((c) => c.key === key)!;
const plain = (value: number) => ({ value, plain: "a number of its own" });
const again = async (k: Kit) => {
  file.again();
  await draw(k);
  file.again();
  expect((await plan(k)).filter((c) => c.what !== "gone")).toEqual([]);
};
const round = (v: number) => Math.round(v * 10) / 10;
const place = ({ x, y }: Any) => [x, y].map(round);
const meet = (a: Box, b: Box) => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;
/** Those that lie over one another. */
const over = (nodes: Any[]) => nodes.flatMap((a, i) => nodes.slice(i + 1).filter((b) => meet(a, b)).map((b) => `${a.name} and ${b.name}`));
/** Those that reach out of what holds them. */
const outside = (n: Any) => n.children.filter((c: Any) => c.x < 0 || c.y < 0 || c.x + c.width > n.width + 0.01 || c.y + c.height > n.height + 0.01).map((c: Any) => c.name);
const examples = () => starting("example/").filter((n) => n.type === "INSTANCE");
/** How a part is laid out: its looks, and all round it from its corner. */
const inPart = (key: string) => {
  const set = one(key);
  const at = (n: Any, x = 0, y = 0) => [keyOf(n), [n.x - x, n.y - y, n.width, n.height].map(round)];
  return Object.fromEntries([["size", [set.width, set.height].map(round)], ...set.children.map((n: Any) => at(n)), ...starting(`${key}/`).filter((n) => n.parent.id === set.parent.id).map((n) => at(n, set.x, set.y))]);
};
const inExamples = () => Object.fromEntries(one("section/Examples").children.map((n: Any) => [keyOf(n), [n.x, n.y, n.width, n.height].map(round)]));
/** The same of a new file. */
const inNew = async <T>(k: Kit, read: () => T): Promise<T> => {
  const now = figma;
  (globalThis as Any).figma = standIn().figma;
  await draw(k);
  const is = read();
  (globalThis as Any).figma = now;
  return is;
};
/** One look, one example and one group of tokens more. */
const more = (from = kit) => later((k) => {
  const { variants } = partOf(k, "chip");
  variants.push(...variants.filter((v) => v.look.Fill === "Step").map((v) => ({ ...structuredClone(v), look: { ...v.look, Fill: "Extra" } })));
  k.examples.push(...k.examples.filter((e) => e.key.startsWith("example/chip-step/")).map((e) => ({ ...structuredClone(e), key: e.key.replace("chip-step", "chip-extra"), name: "Chip, extra" })));
  const space = k.variables.find((v) => v.key === "Size and type/space/3")!;
  k.variables.push({ ...space, key: "Size and type/shade/3", name: "shade/3", css: "--shade-3" });
}, from);
const other = (width: number, height: number, x: number, y: number, into: Any = page()): Any => {
  const n = figma.createRectangle();
  n.name = "Mine";
  n.resize(width, height);
  into.appendChild(n);
  Object.assign(n, { x, y });
  return n;
};

beforeEach(async () => {
  file = standIn();
  (globalThis as Any).figma = file.figma;
  await draw(kit);
});

test("looks, their names and grounds, and the examples, are laid out again as in a new file when they grow or shrink", async () => {
  const wide = later((k) => {
    Object.assign(k.variables.find((v) => v.key === "Size and type/space/3")!, { value: 48, code: "48px" });
    partOf(k, "chip").variants.forEach((v) => void (v.tree.fields.height = plain(90)));
  });
  for (const k of [wide, kit]) {
    await again(k);
    for (const c of kit.components) expect(inPart(c.key), c.name).toEqual(await inNew(k, () => inPart(c.key)));
    expect(inExamples()).toEqual(await inNew(k, inExamples));
    for (const c of kit.components) expect([over([...one(c.key).children]), outside(one(c.key))], c.name).toEqual([[], []]);
    expect(over(examples())).toEqual([]);
  }
});

test("a look or an example that has another name in the code takes its place, and the old one comes after the rest", async () => {
  const next = later((k) => {
    for (const { look } of partOf(k, "chip").variants) if (look.Fill === "Person") look.Fill = "Human";
    for (const e of k.examples) {
      if (e.tree.look!.Fill === "Person") e.tree.look!.Fill = "Human";
      e.key = e.key.replace("chip-person", "chip-human");
    }
  });
  const old = one("chip/Theme=Dark, Fill=Person");
  await again(next);
  const fresh = await inNew(next, () => ({ ...inPart("chip"), ...inExamples() }));
  const [is, places] = [{ ...inPart("chip"), ...inExamples() }, Object.keys(fresh).filter((key) => !/size|ground/.test(key))];
  for (const key of places) expect(is[key], key).toEqual(fresh[key]);
  const set = one("chip");
  expect([over([...set.children]), outside(set), over(examples())]).toEqual([[], [], []]);
  // It keeps its name over it, and stands on its own theme's ground with it.
  const [name, ground] = [one("chip/name/Theme=Dark, Fill=Person"), one("chip/ground/Dark")];
  expect(place(name)).toEqual([set.x + old.x, set.y + old.y - 38].map(round));
  expect([old.x + old.width <= ground.width, set.y + old.y > ground.y, set.y + old.y + old.height < ground.y + ground.height]).toEqual([true, true, true]);
  // Deleted, as the plan says, it leaves no gap.
  for (const theme of ["Light", "Dark"]) for (const key of [`chip/Theme=${theme}, Fill=Person`, `chip/name/Theme=${theme}, Fill=Person`, `example/chip-person/${theme.toLowerCase()}`]) one(key).remove();
  const last = later((k) => void (partOf(k, "lights").about += " More."), next);
  await again(last);
  expect([inPart("chip"), inExamples()]).toEqual(await inNew(last, () => [inPart("chip"), inExamples()]));
});

test("a new copy is put in its place, also where an empty note of it reads its original's", async () => {
  const is = inExamples();
  file = standIn({ through: true });
  (globalThis as Any).figma = file.figma;
  await draw(kit);
  expect(inExamples()).toEqual(is);
});

test("what stood round a look or a part that is gone is said, once that is deleted as the plan says", async () => {
  const next = later((k) => {
    k.components = k.components.filter((c) => c.key !== "link");
    const chip = partOf(k, "chip");
    chip.variants = chip.variants.filter((v) => v.look.Fill !== "Person");
    k.examples = k.examples.filter((e) => !e.key.includes("chip-person"));
  });
  const saidGone = async () => {
    file.again();
    return (await plan(next)).filter((c) => c.what === "gone").map((c) => c.says);
  };
  const round = (says: string[]) => says.filter((s) => /heading|about|ground|name of/.test(s));
  file.again();
  await draw(next);
  // While the part itself is there, it stands for all round it.
  expect(await saidGone()).toHaveLength(5);
  expect(round(await saidGone())).toEqual([]);
  one("link").remove();
  for (const n of one("chip").children.filter((n: Any) => n.name.includes("Person"))) n.remove();
  const left = round(await saidGone()).join("\n");
  for (const what of ["Link, heading", "Link, light ground", "Link, dark ground", "Theme=Dark, State=Rest", "Theme=Dark, Fill=Person"]) expect(left).toContain(what);
  for (const n of [...starting("link/"), ...starting("chip/name/").filter((n) => keyOf(n).includes("Person"))]) n.remove();
  expect(round(await saidGone())).toEqual([]);
});

test("what has grown moves the rest on once, not again each time something else changes", async () => {
  const colour = (r: number) => (k: Kit) => void (k.variables.find((v) => v.type === "COLOR")!.value = { r, g: 0, b: 0, a: 1 });
  const taller = later((k) => {
    k.variables.find((v) => v.key === "Size and type/terminal/title/line")!.value = 36;
  });
  // A person has a part closer under another than the plugin puts it, and the upper one larger.
  const [upper, lower] = [one("link"), one("lights")];
  const all = starting("lights/").filter((n) => n.parent.id === lower.parent.id);
  const top = Math.min(lower.y, ...all.map((n) => n.y));
  for (const n of [lower, ...all]) n.y -= top - (upper.y + upper.height) - 10;
  upper.resizeWithoutConstraints(upper.width, upper.height + 40);
  await again(taller);
  const places = () => Object.fromEntries(page().findAll((n: Any) => ["PAGE", "SECTION"].includes(n.parent.type)).map((n: Any) => [`${keyOf(n)} ${n.id}`, [n.x, n.y, n.width, n.height].map(round)]));
  const is = places();
  await again(later(colour(0.2), taller));
  expect(places()).toEqual(is);
  await again(later(colour(0.4), taller));
  expect(places()).toEqual(is);
});

test("a part that grows moves on what is under it, with all that stands round that, and a person's notes too", async () => {
  const mine = other(200, 20, 60, 0, one("section/Atoms"));
  mine.y = one("link").y + one("link").height + 30;
  const before = inPart("lights");
  const gap = one("lights/heading").y - mine.y;
  const next = later((k) => {
    const { variants } = partOf(k, "link");
    for (const v of variants) v.tree.fields.height = plain(200);
    variants.push(...variants.filter((v) => v.look.State === "Rest").map((v) => ({ ...structuredClone(v), look: { ...v.look, State: "Busy" } })));
  });
  await again(next);
  expect(mine.y).toBeCloseTo(one("link").y + one("link").height + 30, 1);
  expect(one("lights/heading").y - mine.y).toBeCloseTo(gap, 1);
  expect(inPart("lights")).toEqual(before);
  expect(outside(one("section/Atoms"))).toEqual([]);
});

test("a longer description moves its part down, not up into the one above", async () => {
  const [top, last] = [one("lights/heading").y, one("theme-switch/heading").y];
  const next = later((k) => void (partOf(k, "lights").about = "Three lights in the corner of a window. ".repeat(12)));
  await again(next);
  expect(one("lights/heading").y).toBeCloseTo(top, 1);
  expect(inPart("lights")).toEqual(await inNew(next, () => inPart("lights")));
  expect(one("theme-switch/heading").y).toBeGreaterThan(last + 40);
  expect(over(starting("lights/").filter((n) => /heading|about|link/.test(keyOf(n))))).toEqual([]);
});

test("what a person moved stays where they put it when the code has a look, an example and a group of tokens more", async () => {
  const things = [one("chip/Theme=Light, Fill=Step"), one("chip/heading"), one("example/nav/light"), one("foundations/Radius"), one("foundations/Text styles")];
  Object.assign(things[0], { x: things[0].x, y: one("chip").height + 40 });
  one("chip").resizeWithoutConstraints(one("chip").width, one("chip").height + 200);
  Object.assign(things[1], { x: 900, y: 4000 });
  Object.assign(things[2], { x: 40, y: 3000 });
  Object.assign(things[3], { x: 30, y: 2500 });
  Object.assign(things[4], { x: 6000, y: 700 });
  const were = things.map(place);
  const groups = one("section/Foundations").children.map((n: Any) => [n, place(n)]);
  await again(more());
  expect(things.map(place)).toEqual(were);
  expect(groups.map(([n]: Any) => place(n))).toEqual(groups.map(([, at]: Any) => at));
  expect([over([...one("chip").children]), outside(one("chip")), over(examples()), over([...one("section/Foundations").children])]).toEqual([[], [], [], []]);
  // The name of a look goes with it.
  expect(place(one("chip/name/Theme=Light, Fill=Step"))).toEqual([one("chip").x + things[0].x, one("chip").y + things[0].y - 38].map(round));
});

test("a part moved with all that stands round it is laid out there, and one moved alone is followed", async () => {
  const [link, lights] = ["link", "lights"].map((key) => [one(key), ...starting(`${key}/`)]);
  for (const n of link) n.x += 3000;
  Object.assign(lights[0], { x: 2000, y: 3000 });
  const next = later((k) => ["link", "lights"].forEach((key) => partOf(k, key).variants.forEach((v) => void (v.tree.fields.height = plain(80)))));
  await again(next);
  expect([place(one("link")), place(one("lights"))]).toEqual([[3048, 226], [2000, 3000]]);
  for (const key of ["link", "lights"]) expect(inPart(key), key).toEqual(await inNew(next, () => inPart(key)));
});

test("a part with another level in the code goes to that section, with all that stands round it as it stood", async () => {
  // One heading someone put beside its part.
  Object.assign(one("chip/heading"), { x: one("chip").x + 500, y: one("chip").y - 200 });
  const as = inPart("chip");
  const next = later((k) => ["chip", "link"].forEach((key) => void (partOf(k, key).level = key === "chip" ? "Atoms" : "Organisms")));
  file.again();
  expect((await plan(next)).map((c) => `${c.what}: ${c.says}`).sort()).toEqual(["change: Chip: section goes from Molecules to Atoms", "change: Link: section goes from Atoms to Organisms"]);
  expect((await check(next)).unexplained).toHaveLength(2);
  await again(next);
  expect([one("chip"), ...starting("chip/")].map((n) => keyOf(n.parent)).filter((k) => k !== "section/Atoms" && k !== "chip")).toEqual([]);
  expect([keyOf(one("link").parent), keyOf(one("link/heading").parent)]).toEqual(["section/Organisms", "section/Organisms"]);
  expect(inPart("chip")).toEqual(as);
  for (const name of ["Atoms", "Molecules", "Organisms"]) expect([over(one(`section/${name}`).children.filter((n: Any) => !/ground|name/.test(keyOf(n)))), outside(one(`section/${name}`))], name).toEqual([[], []]);
  // One that a person keeps elsewhere stays there.
  one("section/Organisms").appendChild(one("chip"));
  Object.assign(one("chip"), { x: 60, y: 9000 });
  await again(kit);
  expect([keyOf(one("chip").parent), place(one("chip")), keyOf(one("link").parent)]).toEqual(["section/Organisms", [60, 9000], "section/Atoms"]);
});

test("a part someone took out of its section leaves what stood round it as it was, and nothing more is made for it there", async () => {
  const box = figma.createFrame() as Any;
  page().appendChild(box);
  Object.assign(box, { x: 9000, y: 500 });
  box.resize(2000, 900);
  box.appendChild(one("chip"));
  Object.assign(one("chip"), { x: 700, y: 20 });
  const left = () => Object.fromEntries(starting("chip/").map((n) => [keyOf(n), [n.x, n.y, n.width, n.height].map(round)]));
  const were = left();
  await again(more());
  expect(left()).toEqual(were);
  expect([place(one("chip")), over([...one("chip").children]), outside(one("chip"))]).toEqual([[700, 20], [], []]);
});

test("a look of a person's own stays, unless one of the code's comes where it is", async () => {
  const set = one("chip");
  const [apart, inWay] = ["Mine 1", "Mine 2"].map((name) => {
    const n = one("chip/Theme=Light, Fill=Step").clone();
    set.appendChild(n);
    n.name = `Theme=Light, Fill=${name}`;
    return n;
  });
  Object.assign(apart, { x: 40, y: set.height + 60 });
  // Where the next look will stand.
  Object.assign(inWay, { x: set.width - 16, y: 60 });
  set.resizeWithoutConstraints(set.width + 300, set.height + 200);
  const [size, was] = [[set.width, set.height], place(apart)];
  await again(more());
  expect(place(apart)).toEqual(was);
  expect([over([...set.children]), outside(set)]).toEqual([[], []]);
  expect([set.width >= size[0], set.height >= size[1]]).toEqual([true, true]);
  for (const key of ["chip/Theme=Light, Fill=Extra", "chip/Theme=Dark, Fill=Extra"]) expect(place(one(key))).toEqual(await inNew(more(), () => place(one(key))));
});

test("a set that a person gave auto layout lays itself out", async () => {
  const set = one("chip");
  Object.assign(set, { layoutMode: "HORIZONTAL", itemSpacing: 24, layoutSizingHorizontal: "HUG", layoutSizingVertical: "HUG" });
  await again(more());
  expect([set.layoutSizingHorizontal, set.layoutSizingVertical, set.itemSpacing]).toEqual(["HUG", "HUG", 24]);
});

test("a section that grows moves on what a person put beside it on the page", async () => {
  const atoms = one("section/Atoms");
  const mine = other(60, 400, atoms.x + atoms.width + 10, 100);
  const theirs = other(300, 100, atoms.x, atoms.y + atoms.height + 40);
  const size = [atoms.width, atoms.height];
  const wide = later((k) => partOf(k, "link").variants.forEach((v) => Object.assign(v.tree.fields, { width: plain(700), height: plain(300) })));
  await again(wide);
  expect([atoms.width > size[0] + 100, atoms.height > size[1] + 100]).toEqual([true, true]);
  expect([mine.x, theirs.y]).toEqual([atoms.x + atoms.width + 10, atoms.y + atoms.height + 40]);
  expect(over([...page().children])).toEqual([]);
});

test("a Draw of new code that is stopped anywhere leaves nothing out of its place once it is drawn again", async () => {
  const next = later((k) => {
    Object.assign(k.variables.find((v) => v.key === "Size and type/space/3")!, { value: 48, code: "48px" });
    partOf(k, "chip").variants.forEach((v) => void (v.tree.fields.height = plain(90)));
  }, more());
  const everything = () => page().findAll().map((n: Any) => `${keyOf(n)} ${n.type} at ${[n.x, n.y, n.width, n.height].map(round)}`).sort();
  await again(next);
  const whole = everything();
  let stopped = 0;
  for (let after = 5; ; after += 11) {
    file = standIn();
    (globalThis as Any).figma = file.figma;
    await draw(kit);
    file.again();
    file.stopAfter(after);
    const cut = await draw(next).then(() => false, () => true);
    file.stopAfter(Infinity);
    if (!cut) break;
    stopped++;
    file.again();
    expect((await plan(next)).length, `stopped after ${after}`).toBeGreaterThan(0);
    file.again();
    expect((await check(next)).unexplained.length, `stopped after ${after}`).toBeGreaterThan(0);
    await again(next);
    expect(everything(), `stopped after ${after}`).toEqual(whole);
  }
  expect(stopped).toBeGreaterThan(6);
});
