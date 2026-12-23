// The kit written from this system's own Storybook, as built: what Figma is told of each part is what the code draws.
import { expect, test } from "@playwright/test";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generate, write } from "../../skills/figma-design-system/scripts/generate.mjs";
import { checkKit, lookName, type Component, type Kit, type Layer } from "../../skills/figma-design-system/scripts/kit-format.mjs";
import settings from "../settings.mjs";

test.describe.configure({ mode: "serial" });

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

test("Link, Lights, Theme switch and Chip, in every look", () => {
  expect(Object.fromEntries(["link", "lights", "theme-switch", "chip"].map((k) => [k, part(k).variants.length]))).toEqual({ link: 6, lights: 2, "theme-switch": 6, chip: 8 });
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

test("text styles hold their size, line, weight and font, each tied", () => {
  const style = (name: string) => kit.textStyles.find((s) => s.name === name)!.fields;
  expect(style("Body")).toEqual({
    fontFamily: { value: "JetBrains Mono", tie: "Size and type/font/mono" },
    fontSize: { value: 14, tie: "Size and type/type/body/size" },
    fontWeight: { value: 400, tie: "Size and type/weight/regular" },
    lineHeight: { value: 22, tie: "Size and type/type/body/line" },
  });
  expect(style("Body, underlined")).toEqual({ ...style("Body"), textDecoration: { value: "UNDERLINE", plain: expect.any(String) } });
  expect(style("Chip")).toMatchObject({ fontWeight: { value: 700 }, lineHeight: { value: 20, tie: "Size and type/diagram/chip-line" } });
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

test("the Examples: the four Chips with their own words, light and dark", () => {
  const chips = kit.examples.filter((e) => e.tree.of === "chip");
  expect(chips).toHaveLength(8);
  expect(new Set(chips.map((e) => e.tree.set?.Words))).toEqual(new Set(["Drafts the reply", "Reads the draft", "Checks the facts", "The reply"]));
});

test("made again, it is the same to the byte", async () => {
  test.setTimeout(120_000);
  const again = await generate(settings);
  expect(JSON.stringify(again.kit)).toBe(JSON.stringify(kit));
  expect([...again.pictures].every(([name, b]) => b.equals(made.pictures.get(name)!))).toBe(true);
});

test("it is written whole, and pictures no part has any more are gone", () => {
  const out = join(mkdtempSync(join(tmpdir(), "kit-")), "kit");
  mkdirSync(join(out, "pictures"), { recursive: true });
  writeFileSync(join(out, "pictures", "old.png"), "");
  write(out, made);
  expect(JSON.parse(readFileSync(join(out, "kit.json"), "utf8"))).toEqual(kit);
  expect(readdirSync(join(out, "pictures")).sort()).toEqual(kit.components.flatMap((c) => c.variants.map((v) => v.picture.replace("pictures/", ""))).sort());
});

test("a story that isn't there, or a Storybook that isn't built, is named with what to do", async () => {
  const parts = settings.parts.map((p) => (p.key === "chip" ? { ...p, story: "molecules-chip--gone" } : p));
  await expect(generate({ ...settings, parts })).rejects.toThrow(/Chip.*molecules-chip--gone/);
  await expect(generate({ ...settings, storybook: join(tmpdir(), "no-such-storybook") })).rejects.toThrow(/npm run build/);
});
