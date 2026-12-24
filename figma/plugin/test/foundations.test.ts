// The Foundations, drawn again: a token has one row, which follows its name and says so when the code drops the token.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
/** The kit after a change in the code. */
const later = (change: (k: Kit) => void) => {
  const next = structuredClone(kit);
  change(next);
  return next;
};
const token = (k: Kit, name: string) => k.variables.find((v) => v.name === name)!;
const foundations = (): Any => figma.currentPage.children[0];
const column = (name: string): Any => foundations().children.find((n: Any) => keyOf(n) === `foundations/${name}`);
const names = (group: string): string[] => column(group).children.map((n: Any) => n.name);
/** The rows whose first words are these: a token's name. */
const rows = (name: string): Any[] => foundations().findAll((n: Any) => n.type === "FRAME" && n.children.some((c: Any) => c.name === "name" && c.characters === name));
const words = (row: Any): string => row.children.at(-1).characters;
const said = (changes: { says: string }[]) => changes.map((c) => c.says);
/** The columns, or the stamp, that lie over one another. */
const over = () => {
  const all: Any[] = foundations().children;
  return all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).map((b) => `${a.name} over ${b.name}`));
};
/** Draws a kit, and holds it to what it said it would do, and to being done after. */
const drawn = async (k: Kit) => {
  const planned = await plan(k);
  expect(await draw(k)).toEqual(planned);
  return said(planned);
};

beforeEach(async () => {
  (globalThis as Any).figma = standIn().figma;
  await draw(kit);
});

test("a token renamed in the code keeps its row, under its new name", async () => {
  const [row] = rows("space/3");
  const next = later((k) => void (token(k, "space/3").name = "space/three"));
  expect(await drawn(next)).toEqual(["space/three in Size and type: name goes from space/3 to space/three"]);
  expect([rows("space/3"), rows("space/three").map((r) => r.id), row.name]).toEqual([[], [row.id], "space/three"]);
  expect(await plan(next)).toEqual([]);
});

test("a token whose new name puts it in another group moves there, and back, in its place", async () => {
  const [row] = rows("space/3");
  const before = names("Space");
  const next = later((k) => void (token(k, "space/3").name = "radius/three"));
  expect(await drawn(next)).toEqual(["radius/three in Size and type: name goes from space/3 to radius/three"]);
  expect([keyOf(row.parent), names("Space"), rows("space/3")]).toEqual(["foundations/Radius", before.filter((n) => n !== "space/3"), []]);
  expect(await plan(next)).toEqual([]);
  expect((await check(next)).unexplained).toEqual([]);
  await drawn(kit);
  expect([names("Space"), rows("space/3")[0].id]).toEqual([before, row.id]);
});

test("a group whose tokens all move to a new one is said, and stays until someone deletes it", async () => {
  const count = names("Space").length;
  const next = later((k) => k.variables.forEach((v) => void (v.name = v.name.replace(/^space\//, "gap/"))));
  const lines = await drawn(next);
  expect(lines.filter((l) => l.includes("Foundations"))).toEqual(["Foundations: Gap", "Foundations: Space is no longer in the code. It stays until you delete it"]);
  expect([names("Gap").length, names("Space"), over()]).toEqual([count, ["heading"], []]);
  column("Space").remove();
  expect(await plan(next)).toEqual([]);
});

test("a token the code no longer has is marked so in its row, which goes last", async () => {
  await draw(later((k) => void k.textStyles.push({ ...k.textStyles[0], key: "style/Note/small", name: "Note/small" })));
  const dropped = ["breakpoint/md", "color/lime", "Note/small"];
  const next = later((k) => void (k.variables = k.variables.filter((v) => !dropped.includes(v.name))));
  const gone = (what: string) => `${what} is no longer in the code. It stays until you delete it`;
  const marked = (name: string) => `Foundations, ${name} is marked as no longer in the code`;
  const left = [gone("breakpoint/md in Size and type"), gone("color/lime in Colour light"), gone("color/lime in Colour dark"), gone("The text style Note/small")];
  const lines = await drawn(next);
  expect(lines.sort()).toEqual([...left, ...dropped.map(marked)].sort());
  for (const name of dropped) {
    const [row] = foundations().findAll((n: Any) => n.name === name && n.type === "FRAME");
    expect([words(row), row.parent.children.at(-1).name, row.parent.children[0].name], name).toEqual(["no longer in the code", name, "heading"]);
  }
  // Said once, it is only what is left to delete.
  expect(said(await plan(next)).sort()).toEqual(left.sort());
});

test("a token that comes back has its value again, in its place", async () => {
  const before = names("Breakpoint");
  const value = words(rows("breakpoint/md")[0]);
  const without = later((k) => void (k.variables = k.variables.filter((v) => v.name !== "breakpoint/md")));
  // Another token's name changes the order of the rest: what is gone stays last, and the heading first.
  await drawn(without);
  const turned = structuredClone(without);
  turned.variables.reverse();
  await draw(turned);
  expect([names("Breakpoint")[0], names("Breakpoint").at(-1)]).toEqual(["heading", "breakpoint/md"]);
  await draw(kit);
  expect([names("Breakpoint"), words(rows("breakpoint/md")[0]), rows("breakpoint/md").length, await plan(kit)]).toEqual([before, value, 1, []]);
});

test("a row whose variable someone deleted is said, and so is a group with no rows left", async () => {
  const without = later((k) => void (k.variables = k.variables.filter((v) => !v.name.startsWith("breakpoint/"))));
  await drawn(without);
  for (const v of await figma.variables.getLocalVariablesAsync()) if (v.name.startsWith("breakpoint/")) v.remove();
  const count = names("Breakpoint").length - 1;
  const lines = said(await plan(without));
  expect(lines).toHaveLength(count);
  expect(lines).toContain("Foundations, breakpoint/md is no longer in the code. It stays until you delete it");
  for (const row of column("Breakpoint").children.slice(1)) row.remove();
  expect(said(await plan(without))).toEqual(["Foundations: Breakpoint is no longer in the code. It stays until you delete it"]);
});

test("a row someone took out of its group is put back, not drawn twice", async () => {
  const [row] = rows("space/3");
  const before = names("Space");
  foundations().appendChild(row);
  expect(await drawn(kit)).toEqual(["Foundations: Space, space/3: put in its place"]);
  expect([names("Space"), rows("space/3").map((r) => r.id), await plan(kit)]).toEqual([before, [row.id], []]);
});

test("groups that grow move on what is under or beside them, and nothing else", async () => {
  expect(over()).toEqual([]);
  const more = later((k) => {
    const [space, radius] = [token(k, "space/3"), token(k, "radius/pill")];
    for (const n of [91, 92, 93, 94]) k.variables.push({ ...space, key: `Size and type/space/${n}`, name: `space/${n}`, css: `--space-${n}` });
    k.variables.push({ ...radius, key: "Size and type/radius/long", name: `radius/${"long-".repeat(30)}`, css: "--radius-long" });
  });
  // One a person has put somewhere else stays there.
  const mine = column("Text styles");
  Object.assign(mine, { x: -2000, y: 5000 });
  const tops = new Map<Any, number>(foundations().children.map((n: Any) => [n, n.y]));
  await drawn(more);
  expect([over(), mine.x, mine.y]).toEqual([[], -2000, 5000]);
  expect([...tops].filter(([n, y]) => n.y < y)).toEqual([]);
  expect(foundations().height).toBeGreaterThan(5000);
});

test("no two layers of the Foundations have the same key, whatever the tokens are called", async () => {
  const odd = later((k) => {
    const space = token(k, "space/3");
    for (const name of ["row", "row/1", "leaf", "leaf/name", "leaf/name/value"]) k.variables.push({ ...space, key: `Size and type/${name}`, name, css: `--${name.replace(/\//g, "-")}` });
  });
  await drawn(odd);
  const keys = foundations().findAll(() => true).map(keyOf);
  expect([keys.filter((k: string, i: number) => !k || keys.indexOf(k) !== i), await plan(odd)]).toEqual([[], []]);
});
