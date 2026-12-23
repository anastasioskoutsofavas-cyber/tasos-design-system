// The plugin against this system's own kit, in a stand-in for Figma that is as strict as Figma.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test } from "vitest";
import type { Component, Kit, Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { lookName } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn, type Options } from "./figma.ts";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const page = () => figma.currentPage as Any;
const open = (options?: Options) => {
  const made = standIn(options);
  (globalThis as Any).figma = made.figma;
  return made;
};
const drawn = (key: string): Any => page().findOne((n: Any) => keyOf(n) === key);
const variables = async () => new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [keyOf(v), v as Any]));

beforeEach(() => void open());

test("the kit's variables: their collections, values, scopes, words and names in code", async () => {
  await draw(kit);
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  expect(collections.map((c) => [c.name, c.variableIds.length, c.modes.length])).toEqual([["Colour light", 38, 1], ["Colour dark", 38, 1], ["Size and type", 105, 1]]);
  const all = await variables();
  expect([...all.keys()].sort()).toEqual(kit.variables.map((v) => v.key).sort());
  for (const v of kit.variables) {
    const there = all.get(v.key);
    expect([there.name, there.resolvedType, there.scopes]).toEqual([v.name, v.type, v.scopes]);
    expect(there.codeSyntax).toEqual(v.css ? { WEB: `var(${v.css})` } : {});
    expect(there.description).toContain(String(v.code));
    const value = Object.values(there.valuesByMode)[0] as Any;
    if (typeof v.value === "object" && "link" in v.value) expect(value).toEqual({ type: "VARIABLE_ALIAS", id: all.get(v.value.link).id });
    else if (typeof v.value === "object") for (const c of "rgba") expect(value[c]).toBeCloseTo((v.value as Any)[c], 4);
    else if (typeof v.value === "number") expect(value).toBeCloseTo(v.value, 3);
    else expect(value).toBe(v.value);
  }
});

test("the text styles are tied to their size, line, weight and font", async () => {
  await draw(kit);
  const styles = await figma.getLocalTextStylesAsync();
  expect(styles.map((s) => [s.name, s.fontName.style])).toEqual([["Body", "Regular"], ["Body, underlined", "Regular"], ["Chip", "Bold"]]);
  expect(styles.map((s) => s.textDecoration)).toEqual(["NONE", "UNDERLINE", "NONE"]);
  const all = await variables();
  expect(styles[0].boundVariables).toMatchObject({ fontSize: { id: all.get("Size and type/type/body/size").id }, lineHeight: { id: all.get("Size and type/type/body/line").id }, fontWeight: {}, fontFamily: {} });
});

test("each part is one set of variants, with its description and its Storybook link", async () => {
  await draw(kit);
  for (const c of kit.components) {
    const set = drawn(c.key);
    expect([set.type, set.name, set.children.map((v: Any) => v.name)]).toEqual(["COMPONENT_SET", c.name, c.variants.map((v) => lookName(v.look))]);
    expect(set.description).toContain(c.about);
    expect(set.documentationLinks).toEqual([{ uri: c.story }]);
    expect(set.fills).toEqual([]);
  }
  expect(page().findAll((n: Any) => n.type === "COMPONENT")).toHaveLength(22);
});

test("Link and Chip have a property for their words, and one that reaches every look", async () => {
  await draw(kit);
  for (const [key, first] of [["link", "Read the notes"], ["chip", "Drafts the reply"]]) {
    const set = drawn(key);
    const [name, def] = Object.entries(set.componentPropertyDefinitions).find(([, d]: Any) => d.type === "TEXT") as Any;
    expect([name.split("#")[0], def.defaultValue]).toEqual(["Words", first]);
    for (const v of set.children) expect(v.findOne((n: Any) => n.type === "TEXT").componentPropertyReferences).toEqual({ characters: name });
  }
  expect(Object.keys(drawn("lights").componentPropertyDefinitions)).toEqual(["Theme"]);
});

/** The variable a layer's field is tied to, whichever way Figma holds it. */
const tieOf = (n: Any, field: string) => {
  const b = n.boundVariables;
  if (field === "strokeWeight" && n.type !== "VECTOR") return b.strokeTopWeight?.id;
  return (field === "cornerRadius" ? b.topLeftRadius : Array.isArray(b[field]) ? b[field][0] : b[field])?.id;
};
const each = (visit: (c: Component, layer: Layer, node: Any) => void) => {
  for (const c of kit.components) {
    for (const v of c.variants) {
      const walk = (l: Layer, n: Any) => {
        visit(c, l, n);
        for (const k of l.layers ?? []) walk(k, n.children.find((x: Any) => x.name === k.name));
      };
      walk(v.tree, drawn(c.key).children.find((x: Any) => x.name === lookName(v.look)));
    }
  }
};

test("every value the code ties to a token is tied to its variable, and every plain one is plain", async () => {
  await draw(kit);
  const all = await variables();
  let tied = 0;
  let plain = 0;
  each((c, l, n) => {
    for (const [f, v] of Object.entries(l.fields)) {
      if (f.startsWith("inset")) continue;
      const on = l.kind === "shape" && f === "strokeWeight" ? n.children[0] : n;
      expect(tieOf(on, f), `${c.key} ${l.name} ${f}`).toBe(v.tie && all.get(v.tie).id);
      if (v.tie) tied++;
      else {
        plain++;
        if (typeof v.value === "number") expect(on[f], `${c.key} ${l.name} ${f}`).toBeCloseTo(v.value, 2);
      }
    }
    for (const [k, list] of [["fills", l.fills ?? []], ["strokes", l.strokes ?? []]] as const) {
      const on = l.kind === "shape" ? n.children[0] : n;
      expect(on[k].map((p: Any) => p.boundVariables.color?.id), `${c.key} ${l.name} ${k}`).toEqual(list.map((v) => v.tie && all.get(v.tie).id));
      tied += list.length;
    }
  });
  expect(tied).toBeGreaterThan(100);
  expect(plain).toBeGreaterThan(50);
});

test("a light part is tied only to light colours, a dark one only to dark", async () => {
  await draw(kit);
  const names = new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [v.id, keyOf(v)]));
  for (const c of kit.components) {
    for (const v of drawn(c.key).children) {
      const colours = [v, ...v.findAll()].flatMap((n: Any) => [...(n.fills ?? []), ...(n.strokes ?? [])]).map((p: Any) => names.get(p.boundVariables.color.id)!.split("/")[0]);
      expect(new Set(colours), `${c.key} ${v.name}`).toEqual(new Set([v.name.includes("Theme=Light") ? "Colour light" : "Colour dark"]));
    }
  }
});

test("a part is as big as in the browser: Chip counts its lines, the switch keeps its 24px", async () => {
  await draw(kit);
  const [step, , focus] = drawn("chip").children;
  // The stand-in's letters are 0.6 of their size wide, as JetBrains Mono's are.
  expect(step.width).toBeCloseTo(160.4, 1);
  expect(step.height).toBeCloseTo(28, 3);
  expect(focus.width).toBeCloseTo(161.4, 1);
  expect(focus.height).toBeCloseTo(29, 3);
  expect([drawn("theme-switch").children[0].width, drawn("lights").children[0].width, drawn("link").children[0].height]).toEqual([24, 52, 22]);
});

test("the keyboard's ring lies outside its part, doesn't move it, and follows its width", async () => {
  await draw(kit);
  const focus = drawn("link").children.find((v: Any) => v.name === "Theme=Light, State=Focus");
  const ring = focus.children.find((n: Any) => n.name === "focus-ring");
  expect(focus.width).toBeCloseTo(117.6, 1);
  expect(focus.clipsContent).toBe(false);
  expect(ring).toMatchObject({ layoutPositioning: "ABSOLUTE", x: -4, constraints: { horizontal: "STRETCH", vertical: "STRETCH" } });
  expect(ring.y).toBeCloseTo(-2.25, 2);
  expect(ring.width).toBeCloseTo(focus.width + 8, 2);
  const set = drawn("link");
  set.editComponentProperty(Object.keys(set.componentPropertyDefinitions).find((k) => k.startsWith("Words"))!, { defaultValue: "Read" });
  expect(focus.width).toBeLessThan(60);
  expect(ring.width).toBeCloseTo(focus.width + 8, 2);
});

test("the moon is outlined in the light and filled in the dark", async () => {
  await draw(kit);
  const moon = (look: string) => drawn("theme-switch").children.find((v: Any) => v.name === look).children[0];
  const light = moon("Theme=Light, State=Rest");
  expect([light.width, light.height, light.children.length]).toEqual([15, 15, 1]);
  expect([light.children[0].fills.length, light.children[0].strokes.length]).toEqual([0, 1]);
  expect(light.children[0].strokeWeight).toBeCloseTo(1.25, 4);
  expect(moon("Theme=Dark, State=Rest").children[0].fills).toHaveLength(1);
});

test("one page with five sections, side by side, each as big as what it holds", async () => {
  await draw(kit);
  expect(figma.root.children).toHaveLength(1);
  const sections = page().children;
  expect(sections.map((s: Any) => [s.type, s.name])).toEqual(["Foundations", "Atoms", "Molecules", "Organisms", "Examples"].map((n) => ["SECTION", n]));
  sections.slice(1).forEach((s: Any, i: number) => expect(s.x).toBeGreaterThan(sections[i].x + sections[i].width));
  for (const s of sections) for (const n of s.children) {
    expect(n.x + n.width, `${s.name}: ${n.name}`).toBeLessThanOrEqual(s.width);
    expect(n.y + n.height, `${s.name}: ${n.name}`).toBeLessThanOrEqual(s.height);
  }
  expect(drawn("chip").parent.name).toBe("Molecules");
  expect(drawn("link").parent.name).toBe("Atoms");
});

const inside = (a: Any, b: Any) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;

test("each part stands on a light and a dark ground, behind it, with every look's name beside it", async () => {
  await draw(kit);
  const paper = await variables();
  for (const c of kit.components) {
    const set = drawn(c.key);
    const siblings = set.parent.children;
    for (const theme of ["Light", "Dark"]) {
      const ground = drawn(`${c.key}/ground/${theme}`);
      expect(ground.fills[0].boundVariables.color.id).toBe(paper.get(`Colour ${theme.toLowerCase()}/color/paper`).id);
      expect(siblings.indexOf(ground)).toBeLessThan(siblings.indexOf(set));
      for (const v of set.children.filter((v: Any) => v.name.includes(`Theme=${theme}`))) {
        const at = { x: set.x + v.x, y: set.y + v.y, width: v.width, height: v.height };
        expect(inside(at, ground), `${c.key} ${v.name}`).toBe(true);
        const name = drawn(`${c.key}/name/${v.name}`);
        expect(inside(name, ground)).toBe(true);
        expect(name.y + name.height).toBeLessThan(at.y);
      }
    }
    // Figma writes a set's name over it, as large at any zoom: at 40% it needs 50.
    const link = drawn(`${c.key}/link`);
    expect(set.y - link.y - link.height).toBeGreaterThanOrEqual(50);
    const boxes = set.children.map((v: Any) => ({ x: v.x, y: v.y, width: v.width, height: v.height }));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y).toBe(true);
  }
});

test("Foundations shows every variable once, clear of the next, and what was drawn from what", async () => {
  await draw(kit, { today: "23 December 2026" });
  const section = page().children[0];
  const names = section.findAll((n: Any) => n.type === "TEXT").map((n: Any) => n.characters);
  for (const name of new Set(kit.variables.map((v) => v.name))) expect(names.filter((n: string) => n === name), name).toHaveLength(1);
  expect(names).toContain(`tasos-design-system ${kit.version}, commit ${kit.commit}, drawn 23 December 2026`);
  const columns = section.children;
  for (const [i, a] of columns.entries()) for (const b of columns.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.name} and ${b.name}`).toBe(true);
});

test("Examples holds eight Chips, light and dark, each fill with its own words", async () => {
  await draw(kit);
  const chips = page().children[4].findAll((n: Any) => n.type === "INSTANCE");
  expect(chips).toHaveLength(8);
  const said = await Promise.all(chips.map(async (n: Any) => [(await n.getMainComponentAsync()).name, n.findOne((t: Any) => t.type === "TEXT").characters]));
  expect(Object.fromEntries(said)).toMatchObject({ "Theme=Light, Fill=Step": "Drafts the reply", "Theme=Light, Fill=Person": "Reads the draft", "Theme=Dark, Fill=Focus": "Checks the facts", "Theme=Dark, Fill=Outcome": "The reply" });
});

test("every layer has a name of its own", async () => {
  await draw(kit);
  expect(page().findAll((n: Any) => /^(Frame|Rectangle|Vector|Text|Group|Ellipse|Component|Section)( \d+)?$/.test(n.name)).map((n: Any) => n.name)).toEqual([]);
});

const nothing = async () => {
  expect(page().children).toEqual([]);
  expect(await figma.variables.getLocalVariableCollectionsAsync()).toEqual([]);
  expect(await figma.getLocalTextStylesAsync()).toEqual([]);
};

test("without the font in bold nothing is drawn, and it says which font and what to do", async () => {
  open({ fonts: ["Inter Regular", "JetBrains Mono Regular"] });
  await expect(draw(kit)).rejects.toThrow(/JetBrains Mono.*bold.*[Ii]nstall/s);
  await nothing();
});

test("a kit with a problem draws nothing, and says what is wrong", async () => {
  const bad = structuredClone(kit);
  bad.components[0].variants[0].tree.layers![0].fields.fontSize = { value: "14px" as Any, plain: "x" };
  await expect(draw(bad)).rejects.toThrow(/14px/);
  await nothing();
});

test("a file with other work in it is left alone", async () => {
  const mine = figma.createFrame();
  await expect(draw(kit)).rejects.toThrow(/new, empty/);
  expect(page().children).toEqual([mine]);
  open();
  figma.variables.createVariableCollection("Mine");
  await expect(draw(kit)).rejects.toThrow(/new, empty/);
  open();
  figma.createPage();
  (figma.root.children[1] as Any).appendChild(figma.createFrame());
  await expect(draw(kit)).rejects.toThrow(/new, empty/);
});

test("the plan says what would be made, and makes nothing", async () => {
  const changes = await plan(kit);
  await nothing();
  expect(changes.every((c) => c.what === "make")).toBe(true);
  expect(changes.map((c) => c.says)).toEqual(expect.arrayContaining(["Chip, in 8 looks", "Link, in 6 looks"]));
});

test("drawn again, nothing is left to do", async () => {
  await draw(kit, { today: "23 December 2026" });
  const before = page().findAll().length;
  expect(await plan(kit)).toEqual([]);
  expect(await draw(kit, { today: "24 December 2026" })).toEqual([]);
  expect(page().findAll()).toHaveLength(before);
  expect(drawn("stamp").characters).toContain("23 December");
});

test("new first words in the code leave the underline where it was", async () => {
  await draw(kit);
  const next = structuredClone(kit);
  const link = next.components.find((c) => c.name === "Link")!;
  link.props[0].default = "Read it all";
  await draw(next);
  const rest = drawn(`${link.key}/Theme=Light, State=Rest/words`);
  const under = () => drawn("link").children.map((v: Any) => v.children[0].textDecoration);
  expect(rest.characters).toBe("Read it all");
  expect(under()).toEqual(["UNDERLINE", "NONE", "NONE", "UNDERLINE", "NONE", "NONE"]);
  expect(await plan(next)).toEqual([]);
});

test("an underline put on or taken off by hand is put right in every look", async () => {
  await draw(kit);
  const words = () => drawn("link").children.map((v: Any) => v.children[0]);
  words()[1].textDecoration = "UNDERLINE";
  expect(words().map((t: Any) => t.textDecoration)).toEqual(Array(6).fill("UNDERLINE"));
  await draw(kit);
  expect(words().map((t: Any) => t.textDecoration)).toEqual(["UNDERLINE", "NONE", "NONE", "UNDERLINE", "NONE", "NONE"]);
  expect(await plan(kit)).toEqual([]);
});
