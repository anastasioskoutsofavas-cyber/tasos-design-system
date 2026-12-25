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
const taller = (key: string, height: number, from = kit) => later((k) => partOf(k, key).variants.forEach((v) => void (v.tree.fields.height = plain(height))), from);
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

test("a part someone put closer to another than its heading needs isn't covered when that one grows, and stands as close", async () => {
  const [above, part] = [one("chip"), one("path-title")];
  // Its heading and its description come over the part above, and the part itself doesn't.
  part.y = above.y + above.height + 20;
  await again(taller("chip", 44));
  const bottom = () => above.y + above.height;
  expect([over([above, part]), over([above, one("path-title/heading")]), round(part.y - bottom())]).toEqual([[], ["Chip and Path title, heading"], 20]);
  await again(taller("chip", 260));
  expect([over([above, part]), over([above, one("path-title/heading")]), round(part.y - bottom())]).toEqual([[], ["Chip and Path title, heading"], 20]);
  // Someone's own section with a part in it, that lies partly on what stands round the next one, is as clear of that.
  const home = figma.createSection() as Any;
  part.parent.appendChild(home);
  Object.assign(home, { name: "Theirs", x: 40, y: above.y - 200 });
  home.resizeWithoutConstraints(above.width + 100, above.height + 210);
  for (const n of [above, ...starting("chip/").filter((n) => n.parent.id === part.parent.id)]) {
    const [x, y] = [n.x, n.y];
    home.appendChild(n);
    Object.assign(n, { x: x - home.x, y: y - home.y });
  }
  const off = part.y - home.y - home.height;
  await again(taller("chip", 400));
  expect([over([home, part]), round(part.y - home.y - home.height)]).toEqual([[], round(off)]);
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

test("what someone put at a part goes with it when what is over it grows, and the rest stays", async () => {
  const [set, section] = [one("lights"), one("section/Atoms")];
  const right = set.x + set.width;
  const at = {
    on: other(40, 20, set.x + 10, set.y + set.height - 30, section),
    over: other(60, 20, right - 30, set.y + 10, section),
    beside: other(90, 40, right + 24, set.y + 60, section),
    under: other(90, 20, right + 24, set.y + 110, section),
    heading: Object.assign(one("lights/heading"), { x: right + 24, y: set.y - 40 }),
  };
  const far = other(60, 20, Math.max(...section.children.map((n: Any) => n.x + n.width)) + 150, set.y + 60, section);
  const [molecules, was] = [one("section/Molecules"), place(far)];
  const mockup = other(150, 200, molecules.x + molecules.width - 100, molecules.y + 30);
  const all = () => [...Object.values(at).map((n) => [n.x - set.x, n.y - set.y].map(round)), [mockup.x - molecules.x, mockup.y - molecules.y].map(round)];
  const [were, x, y] = [all(), molecules.x, set.y];
  await again(taller("link", 200));
  expect([molecules.x > x + 100, set.y > y + 100]).toEqual([true, true]);
  expect(all()).toEqual(were);
  expect(place(far)).toEqual(was);
});

test("what someone put between the looks of a part, or beside them, keeps its place by them", async () => {
  const [set, section] = [one("chip"), one("section/Molecules")];
  const look = (name: string) => { const n = one(`chip/Theme=${name}`); return { x: set.x + n.x, y: set.y + n.y, right: set.x + n.x + n.width, bottom: set.y + n.y + n.height }; };
  const end = () => Math.max(...set.children.filter((n: Any) => n.name.includes("Theme=Light")).map((n: Any) => set.y + n.y + n.height));
  const dark = look("Dark, Fill=Outcome");
  const under = other(set.width, 14, set.x, end() + 12, section);
  const after = other(20, 14, dark.right + 6, dark.y + 4, section);
  const beside = other(90, 40, set.x + set.width + 24, dark.y, section);
  const below = other(90, 20, set.x, set.y + set.height + 10, section);
  const next = more(taller("chip", 90));
  // The first look alone is taller than the rest.
  partOf(next, "chip").variants[0].tree.fields.height = plain(130);
  await again(next);
  const [tall, last] = [look("Light, Fill=Step"), look("Dark, Fill=Extra")];
  expect(tall.bottom - tall.y).toBe(130);
  expect([under.y - end(), after.x - last.right, after.y - last.y, beside.x - set.x - set.width, beside.y - last.y, below.y - set.y - set.height].map(round)).toEqual([12, 6, 4, 24, 0, 10]);
  expect(set.children.filter((n: Any) => [under, after].some((m) => meet({ x: set.x + n.x, y: set.y + n.y, width: n.width, height: n.height }, m))).map((n: Any) => n.name)).toEqual([]);
});

test("what someone put in the room they gave a part stays there when the ground comes under it", async () => {
  const set = one("chip");
  const [right, bottom] = [set.x + set.width, set.y + set.height];
  set.resizeWithoutConstraints(set.width + 300, set.height + 40);
  const mine = [other(100, 20, right + 60, set.y + 80, one("section/Molecules")), other(100, 10, set.x + 20, bottom + 15, one("section/Molecules"))];
  const were = mine.map(place);
  await again(taller("lights", 60));
  expect([one("chip/ground/Dark").width, mine.map(place)]).toEqual([set.width, were]);
});

test("what someone put on the ground of the examples goes with it when the light ones grow", async () => {
  const [section, ground] = [one("section/Examples"), one("examples/ground/Dark")];
  const [mine, apart] = [other(20, 20, ground.x + 6, ground.y + 40, section), other(20, 20, ground.x - 26, ground.y + 40, section)];
  const [from, was] = [ground.x, place(apart)];
  const wide = later((k) => void partOf(k, "nav").variants.filter((v) => v.look.Theme === "Light").forEach((v) => void (v.tree.fields.width = plain(1400))));
  await again(wide);
  expect(ground.x).toBeGreaterThan(from + 100);
  expect([mine.x - ground.x, mine.y - ground.y]).toEqual([6, 40]);
  expect(place(apart)).toEqual(was);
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

test("a part the code no longer has stays where someone put it, and what stood round it where that was", async () => {
  const set = one("chip");
  Object.assign(set, { x: set.x + 77, y: set.y + 78 });
  const next = later((k) => {
    k.components = k.components.filter((c) => c.key !== "chip");
    k.examples = k.examples.filter((e) => !e.key.startsWith("example/chip"));
  });
  const all = () => [set, ...starting("chip/")].map((n) => [n.name, ...place(n)]);
  const were = all();
  for (const height of [60, 90]) {
    await again(taller("link", height, next));
    expect(all()).toEqual(were);
  }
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

test("looks someone put closer together than the plugin does don't come to lie over one another", async () => {
  const set = one("chip");
  const mine = (of: string, name: string, x: number, y: number) => {
    const n = one(`chip/${of}`).clone();
    set.appendChild(n);
    return Object.assign(n, { name, x, y });
  };
  const [light, dark] = ["Light", "Dark"].map((theme) => one(`chip/Theme=${theme}, Fill=Outcome`));
  // Where the next look comes, one a little under it, and one a little under a look of the code's.
  const all = [
    mine("Theme=Light, Fill=Step", "Theme=Light, Fill=Mine 1", light.x + light.width + 48, light.y),
    mine("Theme=Light, Fill=Step", "Theme=Light, Fill=Mine 2", light.x + light.width + 48, light.y + light.height + 20),
    mine("Theme=Dark, Fill=Step", "Theme=Dark, Fill=Mine 3", dark.x, dark.y + dark.height + 20),
  ];
  set.resizeWithoutConstraints(set.width + 300, set.height + 100);
  await again(kit);
  expect(all.map(place)).toEqual([[light.x + light.width + 48, light.y], [light.x + light.width + 48, light.y + light.height + 20], [dark.x, dark.y + dark.height + 20]].map((at) => at.map(round)));
  await again(more(taller("chip", 90)));
  expect([over([...set.children]), outside(set)]).toEqual([[], []]);
  // Two that lay over one another did so on purpose.
  Object.assign(all[0], { x: light.x + 10, y: light.y + 10 });
  const was = place(all[0]);
  await again(more(taller("chip", 60)));
  expect(place(all[0])).toEqual(was);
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

test("parts in a frame or a section of someone's own make room for one another there, and it grows with them", async () => {
  const [section, link, lights, theme] = [one("section/Atoms"), one("link"), one("lights"), one("theme-switch")];
  const box = (into: Any, make: () => Any, at: Box, name: string) => {
    const n = make();
    into.appendChild(n);
    n.resizeWithoutConstraints(at.width, at.height);
    return Object.assign(n, { name, x: at.x, y: at.y });
  };
  const put = (into: Any, all: Any[], dx = 0, dy = 0) => all.forEach((n) => { const { x, y } = n; into.appendChild(n); Object.assign(n, { x: x - dx, y: y - dy }); });
  const whole = (key: string) => [one(key), ...starting(`${key}/`)];
  // Two in a frame in their section, over a third.
  const frame = box(section, () => figma.createFrame(), { x: 10, y: 10, width: section.width - 20, height: lights.y + lights.height + 20 }, "Links and lights");
  put(frame, [...whole("link"), ...whole("lights")], 10, 10);
  // One in a section in a section on a page of their own, each with something beside it.
  const own = figma.createPage() as Any;
  await own.loadAsync();
  const outer = box(own, () => figma.createSection(), { x: 0, y: 0, width: 1400, height: 900 }, "Outer");
  const inner = box(outer, () => figma.createSection(), { x: 40, y: 40, width: 1100, height: 600 }, "Inner");
  put(inner, whole("chip"));
  const [beside, under] = [other(100, 100, 1160, 60, outer), other(400, 200, 0, 940, own)];
  // And one nearly as wide as the words over a part, which go with it where someone moved it alone.
  const small = box(own, () => figma.createSection(), { x: 0, y: 1400, width: 900, height: 500 }, "Small");
  put(small, whole("title-text"), 0, one("title-text/heading").y - 40);
  const [chip, title, about] = [one("chip"), one("title-text"), one("title-text/about")];
  small.resizeWithoutConstraints(about.x + about.width + 10, small.height);
  const first = taller("title-text", 40);
  await again(first);
  title.x += 20;
  expect([outside(inner), outside(small), about.width > title.width]).toEqual([[], [], true]);
  const next = taller("link", 200, taller("chip", 300, more(first)));
  await again(next);
  expect([over([...frame.children].filter((n: Any) => !/ground|name/.test(keyOf(n)))), outside(frame), over(section.children.filter((n: Any) => !/ground|name/.test(keyOf(n)))), outside(section)]).toEqual([[], [], [], []]);
  expect(link.y + link.height).toBeLessThan(lights.y);
  expect(theme.y).toBeGreaterThan(frame.y + frame.height);
  expect(about.x).toBe(title.x);
  expect([outside(inner), outside(small), outside(outer), over([...outer.children]), over([...own.children])]).toEqual([[], [], [], [], []]);
  expect([beside.y, under.x]).toEqual([60, 0]);
  // Nor does any of it change again.
  const all = () => [frame, outer, inner, small, beside, under, link, lights, theme, chip].map((n) => [n.x, n.y, n.width, n.height].map(round));
  const is = all();
  await again(taller("nav-link", 60, next));
  expect(all()).toEqual(is);
  // What is written there anew has its room as well.
  about.remove();
  const edge = title.x + title.width + 40;
  small.resizeWithoutConstraints(edge, small.height);
  expect(outside(small)).toEqual([]);
  await again(next);
  expect([outside(small), one("title-text/about").x + 640 > edge]).toEqual([[], true]);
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
