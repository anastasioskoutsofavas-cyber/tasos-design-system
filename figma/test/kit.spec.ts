// The kit written from this system's own Storybook, as built: what Figma is told of each part is what the code draws.
import { expect, test } from "@playwright/test";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generate, write } from "../../.claude/skills/figma-design-system/scripts/generate.mjs";
import { checkKit, lookName, type Component, type Kit, type Layer } from "../../.claude/skills/figma-design-system/scripts/kit-format.mjs";
import settings from "../settings.mjs";

// In order, in one worker, on one kit; a test that fails doesn't keep the rest from running.
test.describe.configure({ mode: "default" });

let made: Awaited<ReturnType<typeof generate>>;
let kit: Kit;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  made = await generate(settings);
  kit = made.kit;
});

const part = (key: string): Component => kit.components.find((c) => c.key === key)!;
const look = (key: string, name: string) => part(key).variants.find((v) => lookName(v.look) === name)!;
const layer = (tree: Layer, name: string): Layer => {
  const found = [tree, ...(tree.layers ?? [])].find((l) => l.name === name);
  if (!found) throw new Error(`No layer ${name}`);
  return found;
};
/** The size of a PNG, from its header. */
const png = (b: Buffer) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

test("the kit can be drawn", () => {
  expect(checkKit(kit, "tasos-design-system")).toEqual([]);
  expect(kit.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(kit.commit).toMatch(/^[\da-f]{7,}$/);
});

test("ten parts, in 36 looks", () => {
  expect(Object.fromEntries(kit.components.map((c) => [c.key, c.variants.length]))).toEqual({
    link: 6, lights: 2, "theme-switch": 6, chip: 8, "path-title": 2, "title-text": 2, "title-bar": 2, "nav-link": 4, "nav-links": 2, nav: 2,
  });
});

test("Chip: its size, its box and its fills", () => {
  const step = look("chip", "Theme=Light, Fill=Step");
  const focus = look("chip", "Theme=Light, Fill=Focus");
  expect(step.size.width).toBeCloseTo(160.4, 1);
  expect(step.size.height).toBe(28);
  expect(focus.size.width).toBeCloseTo(161.4, 1);
  expect(focus.size.height).toBe(29);
  expect(step.tree.fields).toMatchObject({
    paddingLeft: { value: 12, tie: "Size and type/space/3" },
    paddingTop: { value: 3, plain: expect.stringContaining("padding: 3px var(--space-3)") },
    strokeWeight: { value: 1, tie: "Size and type/diagram/hairline" },
    cornerRadius: { value: 6, tie: "Size and type/diagram/radius" },
  });
  expect(focus.tree.fields.strokeWeight).toEqual({ value: 1.5, plain: expect.stringContaining("1.5px") });
  expect(focus.tree.strokes?.[0].tie).toBe("Colour light/color/blue");
  expect(look("chip", "Theme=Light, Fill=Person").tree.fills?.map((f) => f.tie)).toEqual(["Colour light/color/paper", "Colour light/color/ink-5"]);
  expect(look("chip", "Theme=Dark, Fill=Person").tree.fills?.map((f) => f.tie)).toEqual(["Colour dark/color/paper", "Colour dark/color/ink-5"]);
  expect(layer(look("chip", "Theme=Light, Fill=Outcome").tree, "words").fills?.[0].tie).toBe("Colour light/color/action");
});

test("every Chip holds the same words, as drawn, and its hidden kind only in its description", () => {
  expect(new Set(part("chip").variants.map((v) => layer(v.tree, "words").words))).toEqual(new Set(["Drafts the reply"]));
  expect(new Set(part("chip").variants.map((v) => v.size.width.toFixed(0)))).toEqual(new Set(["160", "161"]));
  expect(JSON.stringify(part("chip").variants)).not.toContain("Agent");
  expect(part("chip").about).toMatch(/not drawn/);
});

test("Link: its words' colour and line in each state, and the keyboard's ring", () => {
  const words = (l: string) => layer(look("link", l).tree, "words");
  expect(words("Theme=Light, State=Rest")).toMatchObject({ fills: [{ tie: "Colour light/color/ink" }], style: "style/Body, underlined" });
  expect(words("Theme=Dark, State=Hover")).toMatchObject({ fills: [{ tie: "Colour dark/color/action" }] });
  expect(words("Theme=Dark, State=Hover").style).toBe("style/Body");
  expect(words("Theme=Light, State=Rest").fields).not.toHaveProperty("textDecoration");
  const ring = layer(look("link", "Theme=Light, State=Focus").tree, "focus-ring");
  expect(ring).toMatchObject({ place: "outside", strokes: [{ tie: "Colour light/focus/color" }], fields: { strokeWeight: { value: 2, tie: "Size and type/focus/width" }, insetX: { value: 2, plain: expect.stringContaining("focus/offset") } } });
  // The ring is round the letters, not the line they sit in: 18.5px of its 22.
  expect(ring.fields.insetY.value).toBeCloseTo(0.25, 2);
  expect(look("link", "Theme=Light, State=Rest").size.height).toBe(22);
  expect(look("link", "Theme=Light, State=Rest").tree.layers?.map((l) => l.name)).toEqual(["words"]);
});

test("Theme switch: a 24px square and its moon, outlined in the light, filled in the dark", () => {
  const light = look("theme-switch", "Theme=Light, State=Rest");
  const dark = look("theme-switch", "Theme=Dark, State=Rest");
  expect(light.size).toEqual({ width: 24, height: 24 });
  expect(light.tree.fields.minWidth).toEqual({ value: 24, plain: expect.stringContaining("24px") });
  const moon = layer(light.tree, "moon");
  expect(moon).toMatchObject({ kind: "shape", fields: { width: { value: 15 }, strokeWeight: { value: 1.25 } }, fills: [], strokes: [{ tie: "Colour light/color/muted" }] });
  expect(moon.path).toContain("<path");
  expect(layer(dark.tree, "moon")).toMatchObject({ fills: [{ tie: "Colour dark/color/ink" }], strokes: [{ tie: "Colour dark/color/ink" }] });
});

test("Lights: three round outlines in the grey", () => {
  const lights = look("lights", "Theme=Light");
  expect(lights.size).toEqual({ width: 52, height: 12 });
  expect(lights.tree.layers).toHaveLength(3);
  for (const l of lights.tree.layers!) {
    expect(l.strokes?.[0].tie).toBe("Colour light/color/muted");
    expect(l.fields).toMatchObject({ width: { tie: "Size and type/terminal/light" }, cornerRadius: { value: 9999, tie: "Size and type/radius/round" } });
  }
  expect(lights.tree.fields.itemSpacing.tie).toBe("Size and type/terminal/light-gap");
});

test("Path title and Title text look as they do in a title bar, and say so", () => {
  for (const theme of ["Light", "Dark"]) {
    const path = look("path-title", `Theme=${theme}`).tree;
    const text = look("title-text", `Theme=${theme}`).tree;
    for (const l of [layer(path, "path"), layer(path, "status"), layer(text, "words")]) {
      expect(l).toMatchObject({ kind: "text", style: "style/Bar title", fills: [{ tie: `Colour ${theme.toLowerCase()}/color/muted` }] });
    }
    // Its own box is the slot's it sits in, so it has none here.
    expect(text.fields).toEqual({});
  }
  expect(layer(look("path-title", "Theme=Light").tree, "status").words).toBe(" — zsh");
  expect(layer(look("path-title", "Theme=Light").tree, "path").fields.textTruncation).toMatchObject({ value: "ENDING" });
  expect(part("path-title").props).toEqual([{ name: "Path", kind: "TEXT", default: "~/notes" }, { name: "Status", kind: "TEXT", default: " — zsh" }]);
  for (const key of ["path-title", "title-text"]) expect(part(key).about).toMatch(/title bar/i);
});

test("Title bar: a row with a line under it, a slot in its middle and one for what follows", () => {
  const { tree, size } = look("title-bar", "Theme=Light");
  expect(size).toEqual({ width: 992, height: 44 });
  expect(tree.fields).toMatchObject({
    width: { value: 992, plain: expect.stringContaining("fills its place") },
    height: { value: 44, tie: "Size and type/terminal/bar" },
    itemSpacing: { value: 16, tie: "Size and type/space/4" },
    paddingLeft: { value: 16, tie: "Size and type/space/4" },
    paddingRight: { value: 16, tie: "Size and type/space/4" },
    strokeBottomWeight: { value: 1, plain: expect.stringContaining("1px") },
  });
  expect(Object.keys(tree.fields).filter((f) => f.startsWith("stroke"))).toEqual(["strokeBottomWeight"]);
  expect(tree.strokes?.[0].tie).toBe("Colour light/color/ink");
  expect(tree.layers?.map((l) => [l.name, l.kind, l.of ?? l.prop])).toEqual([["lights", "copy", "lights"], ["title", "slot", "Title"], ["end", "slot", "End"]]);
  // The line at the bar's foot leaves the middle half a pixel higher.
  expect(layer(tree, "title")).toMatchObject({ place: "own", fields: { middleX: { value: 0 }, middleY: { value: -0.5 }, maxWidth: { value: 832, plain: expect.stringContaining("worked out where it is drawn") } }, layers: [{ kind: "copy", of: "title-text", look: { Theme: "Light" } }] });
  // What follows the title sits in the bar's own row: what is left of it, at its height and with its gap.
  expect(layer(tree, "end").fields).toMatchObject({ layoutSizingHorizontal: { value: "FILL" }, layoutSizingVertical: { value: "FILL" }, itemSpacing: { value: 16, tie: "Size and type/space/4" }, counterAxisAlignItems: { value: "CENTER" } });
  expect(part("title-bar").props).toEqual([{ name: "Title", kind: "SLOT", offers: ["title-text", "path-title"] }, { name: "End", kind: "SLOT", offers: ["nav-links", "theme-switch"] }]);
});

test("Nav link: as tall as the bar, grey, and where you are in ink with its line 4px below", () => {
  const rest = look("nav-link", "Theme=Light, State=Rest");
  const here = look("nav-link", "Theme=Light, State=Here");
  expect(rest.size).toEqual(here.size);
  expect(rest.tree.fields.minHeight).toEqual({ value: 44, tie: "Size and type/terminal/bar" });
  expect(layer(rest.tree, "words")).toMatchObject({ words: "Work", style: "style/Nav link", fills: [{ tie: "Colour light/color/muted" }] });
  expect(layer(here.tree, "words")).toMatchObject({ words: "Work", style: "style/Nav link, underlined 4px below", fills: [{ tie: "Colour light/color/ink" }] });
});

test("Nav links: a row with one slot, at the end of its place", () => {
  const { tree } = look("nav-links", "Theme=Dark");
  expect(tree.fields).toMatchObject({ itemSpacing: { tie: "Size and type/space/4" }, primaryAxisAlignItems: { value: "MAX" } });
  expect(tree.layers).toMatchObject([{ kind: "slot", prop: "Links", fields: { itemSpacing: { tie: "Size and type/space/4" } } }]);
  expect(tree.layers![0].layers!.map((l) => [l.of, l.look, l.set?.Words])).toEqual(["notes:", "Work", "About", "Index"].map((w) => ["nav-link", { Theme: "Dark", State: "Rest" }, w]));
});

test("Nav: a title bar with its slots filled, all in the part's own theme", () => {
  for (const Theme of ["Light", "Dark"]) {
    const { tree, size } = look("nav", `Theme=${Theme}`);
    expect(size).toEqual({ width: 992, height: 44 });
    expect(tree.fields.width).toMatchObject({ value: 992, plain: expect.stringContaining("fills its place") });
    expect(tree.fills?.[0].tie).toBe(`Colour ${Theme.toLowerCase()}/color/paper`);
    const bar = layer(tree, "title-bar");
    expect(bar).toMatchObject({ kind: "copy", of: "title-bar", look: { Theme }, fields: { layoutSizingHorizontal: { value: "FILL" } } });
    expect(bar.slots!.Title).toMatchObject([{ of: "path-title", look: { Theme }, set: { Path: "~/work/garden" } }]);
    const [links, moon] = bar.slots!.End;
    expect(moon).toMatchObject({ of: "theme-switch", look: { Theme, State: "Rest" } });
    expect(links).toMatchObject({ of: "nav-links", look: { Theme }, fields: { layoutSizingHorizontal: { value: "FILL" } } });
    expect(links.slots!.Links.map((l) => [l.set?.Words, l.look])).toEqual([["notes:", "Rest"], ["Work", "Here"], ["About", "Rest"], ["Index", "Rest"]].map(([w, State]) => [w, { Theme, State }]));
  }
  // Its own words, and those of what its slots hold: the title's two and the four links.
  expect(look("nav", "Theme=Light").texts).toBe(6);
});

test("text styles hold their size, line, weight and font, each tied", () => {
  const style = (name: string) => kit.textStyles.find((s) => s.name === name)!.fields;
  expect(style("Body")).toEqual({
    fontFamily: { value: "JetBrains Mono", tie: "Size and type/font/mono" },
    fontSize: { value: 14, tie: "Size and type/type/body/size" },
    fontWeight: { value: 400, tie: "Size and type/weight/regular" },
    lineHeight: { value: 22, tie: "Size and type/type/body/line" },
  });
  // Left to itself, a line is as thick as the browser draws it for letters of that size, and as far below them.
  const thin = { textDecorationThickness: { value: 1, plain: expect.stringContaining("the browser's own for letters of") } };
  expect(style("Body, underlined")).toEqual({ ...style("Body"), textDecoration: { value: "UNDERLINE", plain: expect.any(String) }, ...thin, textDecorationOffset: { value: 1, plain: expect.stringContaining("the browser's own for a line of") } });
  expect(style("Chip")).toMatchObject({ fontWeight: { value: 700 }, lineHeight: { value: 20, tie: "Size and type/diagram/chip-line" } });
  expect(style("Bar title")).toMatchObject({ fontSize: { value: 13, tie: "Size and type/terminal/title/size" }, lineHeight: { value: 16, tie: "Size and type/terminal/title/line" } });
  expect(style("Nav link")).toMatchObject({ fontSize: { value: 13, tie: "Size and type/terminal/title/size" }, lineHeight: { value: 22, tie: "Size and type/type/body/line" } });
  expect(style("Nav link, underlined 4px below")).toEqual({ ...style("Nav link"), textDecoration: { value: "UNDERLINE", plain: expect.any(String) }, ...thin, textDecorationOffset: { value: 4, plain: expect.stringContaining("4px") } });
  expect(kit.textStyles).toHaveLength(6);
});

test("each look has its picture at twice its size, with room round it for a ring", () => {
  for (const c of kit.components) {
    for (const v of c.variants) {
      const { width, height } = png(made.pictures.get(v.picture)!);
      expect(Math.abs(width - (v.size.width + 16) * 2), v.picture).toBeLessThanOrEqual(2);
      expect(Math.abs(height - (v.size.height + 16) * 2), v.picture).toBeLessThanOrEqual(2);
    }
  }
});

test("the Examples: the four Chips with their own words and a Nav, light and dark", () => {
  const chips = kit.examples.filter((e) => e.tree.of === "chip");
  expect(chips).toHaveLength(8);
  expect(new Set(chips.map((e) => e.tree.set?.Words))).toEqual(new Set(["Drafts the reply", "Reads the draft", "Checks the facts", "The reply"]));
  expect(kit.examples.filter((e) => e.tree.of === "nav").map((e) => [e.theme, e.tree.look])).toEqual([["Light", { Theme: "Light" }], ["Dark", { Theme: "Dark" }]]);
});

test("made again, it is the same to the byte", async () => {
  test.setTimeout(120_000);
  const again = await generate(settings);
  expect(JSON.stringify(again.kit)).toBe(JSON.stringify(kit));
  expect([...again.pictures].every(([name, b]) => b.equals(made.pictures.get(name)!))).toBe(true);
});

test("it is written whole, and pictures no part has any more are gone", () => {
  const out = join(mkdtempSync(join(tmpdir(), "kit-")), "kit");
  // The last kit, with a look this one doesn't have.
  const last = structuredClone(kit);
  last.components[0].variants.push({ ...last.components[0].variants[0], picture: "pictures/old.png" });
  write(out, { kit: last, pictures: new Map([...made.pictures, ["pictures/old.png", Buffer.from("old")]]) });
  expect(readdirSync(join(out, "pictures"))).toContain("old.png");
  write(out, made);
  expect(JSON.parse(readFileSync(join(out, "kit.json"), "utf8"))).toEqual(kit);
  expect(readdirSync(join(out, "pictures")).sort()).toEqual(kit.components.flatMap((c) => c.variants.map((v) => v.picture.replace("pictures/", ""))).sort());
});

test("a story that isn't there, or a Storybook that isn't built, is named with what to do", async () => {
  const parts = settings.parts.map((p) => (p.key === "chip" ? { ...p, story: "molecules-chip--gone" } : p));
  await expect(generate({ ...settings, parts })).rejects.toThrow(/Chip.*molecules-chip--gone/);
  await expect(generate({ ...settings, storybook: join(tmpdir(), "no-such-storybook") })).rejects.toThrow(/npm run build/);
});
