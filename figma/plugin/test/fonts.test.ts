// The fonts words are drawn in: found by weight, whatever a font calls it, and never one that nobody was told of.
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn, type Options } from "./figma.ts";

vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const OURS = ["Inter Regular", "Inter Bold", "JetBrains Mono Regular", "JetBrains Mono Bold"];
const open = (options: Options = {}) => void ((globalThis as Any).figma = standIn({ ...options, fonts: [...OURS, ...(options.fonts ?? [])] }).figma);
const chip = async (): Promise<Any> => (await figma.getLocalTextStylesAsync()).find((s) => s.name === "Chip");
const said = async (k: Kit) => (await plan(k)).map((c) => c.says);
/** The kit with its Chip's words in another weight, from a token of that weight or not, and in another font, from a token or not. */
const weighs = (weight: number, { tie = false, family = "", tieFamily = true } = {}) => {
  const k = structuredClone(kit);
  const { fields } = k.textStyles.find((s) => s.name === "Chip")!;
  fields.fontWeight = tie ? { value: weight, tie: "Size and type/weight/chip" } : { value: weight, plain: `font-weight: ${weight}` };
  if (tie) k.variables.push({ ...k.variables.find((v) => v.key === "Size and type/weight/bold")!, key: "Size and type/weight/chip", name: "weight/chip", css: "--weight-chip", value: weight });
  if (family) {
    k.variables.push({ ...k.variables.find((v) => v.key === "Size and type/font/mono")!, key: "Size and type/font/words", name: "font/words", css: "--font-words", value: family });
    fields.fontFamily = tieFamily ? { value: family, tie: "Size and type/font/words" } : { value: family, plain: `font-family: ${family}` };
  }
  return k;
};
const ties = (s: Any) => Object.keys(s.boundVariables).filter((f) => /^font[FW]/.test(f)).sort();

test.each([
  [["Fern Sans/Semibold"], 600, "Semibold"],
  [["Fern Sans/Demi"], 600, "Demi"],
  [["Fern Sans/Ultra Light"], 200, "Ultra Light"],
  [["Fern Sans/Heavy", "Fern Sans/Black"], 800, "Heavy"],
  [["Fern Sans/Book", "Fern Sans/Regular"], 400, "Regular"],
  [["Fern Sans/W6"], 600, "W6"],
])("a font with %s has the weight %i", async (fonts, weight, style) => {
  open({ fonts });
  const k = weighs(weight, { family: "Fern Sans" });
  await draw(k);
  expect((await chip()).fontName).toEqual({ family: "Fern Sans", style });
  expect(await plan(k)).toEqual([]);
});

test("a weight between the named ones is drawn as it is, tied to its token, in a font that can be varied", async () => {
  open({ fonts: ["Fern Sans/Regular", "Fern Sans/Bold"], axes: { "Fern Sans": ["wght"] } });
  const k = weighs(550, { tie: true, family: "Fern Sans" });
  await draw(k);
  expect([(await chip()).fontName.variationSettings, ties(await chip()), await plan(k)]).toEqual([{ wght: 550 }, ["fontFamily", "fontWeight"], []]);
});

test("Figma puts such a weight back when the font is tied, so a font whose weight has no token isn't, and Check says why", async () => {
  open({ fonts: ["Fern Sans/Regular", "Fern Sans/Bold"], axes: { "Fern Sans": ["wght"] } });
  const k = weighs(550, { family: "Fern Sans" });
  await draw(k);
  expect([(await chip()).fontName.variationSettings, ties(await chip()), await plan(k)]).toEqual([{ wght: 550 }, [], []]);
  expect((await check(k)).plain.filter((p) => p.layer === "The text style Chip").map((p) => `${p.field}: ${p.reason}`)).toEqual([
    "font family: Figma puts a weight of 550 back to a named one when the font is tied to a variable",
    "font weight: font-weight: 550",
  ]);
});

test("in a font that can't be varied it is the nearest the font has, as in a browser, and the plan says so first", async () => {
  open({ fonts: ["Fern Sans/Regular", "Fern Sans/Medium", "Fern Sans/Bold"] });
  const k = weighs(550, { tie: true, family: "Fern Sans" });
  expect(await said(k)).toContain("The text style Chip: Fern Sans has no weight 550 in Figma, so its Bold, the nearest, is used");
  await draw(k);
  expect([(await chip()).fontName, ties(await chip()), await plan(k)]).toEqual([{ family: "Fern Sans", style: "Bold" }, ["fontFamily"], []]);
  expect((await check(k)).plain).toContainEqual({ layer: "The text style Chip", field: "font weight", value: "700", reason: "Fern Sans has no weight 550 in Figma, so its Bold, the nearest, is used" });
});

test("a heading put in another font is said by what Figma calls that: by its style, and by its weight only where no style has it", async () => {
  open({ fonts: ["Inter Italic", "Inter/Semi Bold"] });
  await draw(kit);
  expect(await plan(kit)).toEqual([]);
  const heading = figma.currentPage.findOne((n) => keyOf(n) === "chip/heading") as Any;
  await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });
  await figma.loadFontAsync({ family: "Inter", style: "Italic" });
  const to = async (fontName: FontName) => {
    heading.fontName = fontName;
    return (await said(kit)).filter((s) => s.startsWith("Chip: its heading"));
  };
  expect(await to({ family: "Inter", style: "Semi Bold" })).toEqual(["Chip: its heading: font was changed by hand from JetBrains Mono Bold to Inter Semi Bold"]);
  expect(await to({ family: "Inter", style: "Italic" })).toEqual(["Chip: its heading: font was changed by hand from JetBrains Mono Bold to Inter Italic"]);
  expect(await to({ family: "JetBrains Mono", style: "Bold", variationSettings: { wght: 650 } })).toEqual(["Chip: its heading: font was changed by hand from JetBrains Mono Bold to JetBrains Mono 650"]);
  await draw(kit);
  expect([heading.fontName.style, heading.fontName.variationSettings, await plan(kit)]).toEqual(["Bold", { wght: 700 }, []]);
});

test("a named weight the font lacks stops the drawing before anything is made, with its name; so does a font that isn't there", async () => {
  open({ fonts: ["Fern Sans/Regular"] });
  await expect(plan(weighs(600, { family: "Fern Sans" }))).rejects.toThrow("Figma can't find Fern Sans in semibold. Install the font on this computer, start Figma again and draw again. Nothing was drawn.");
  await expect(plan(weighs(550, { family: "Moss Sans" }))).rejects.toThrow("Figma can't find Moss Sans. Install the font");
});

test("a weight the code changes is said as one number to another, and leaves the style's font tied", async () => {
  open();
  await draw(weighs(700));
  // It was the boldest, which the page's headings are in.
  expect(await said(weighs(400))).toEqual(["The text style Chip: font weight goes from 700 to 400", "The page's headings: font goes from JetBrains Mono Bold to JetBrains Mono Regular"]);
  await draw(weighs(400));
  expect([(await chip()).fontName.style, ties(await chip()), await plan(weighs(400))]).toEqual(["Regular", ["fontFamily"], []]);
});

test("a text style may get another font and another weight at once, from a new token or from its own", async () => {
  open({ fonts: ["Fern Sans/Regular"] });
  await draw(kit);
  const other = weighs(400, { family: "Fern Sans" });
  await draw(other);
  expect([(await chip()).fontName, await plan(other)]).toEqual([{ family: "Fern Sans", style: "Regular" }, []]);
  // The token itself gets another font, which has none in bold.
  open({ fonts: ["Fern Sans/Regular"] });
  await draw(kit);
  const all: Kit = JSON.parse(JSON.stringify(kit).replaceAll("JetBrains Mono", "Fern Sans"));
  for (const s of all.textStyles) s.fields.fontWeight = { value: 400, tie: "Size and type/weight/regular" };
  await draw(all);
  expect([(await chip()).fontName, ties(await chip()), await plan(all)]).toEqual([{ family: "Fern Sans", style: "Regular" }, ["fontFamily", "fontWeight"], []]);
});

test("the page's headings are in the kit's boldest, also when the code goes to another font, or a person did", async () => {
  open({ fonts: ["Fern Sans/Regular", "Fern Sans/Semibold", "Inter/Regular"] });
  await draw(kit);
  const headings = () => (figma.currentPage as Any).findAll((n: Any) => n.type === "TEXT" && /(^|\/)heading$/.test(keyOf(n)));
  const fonts = () => [...new Set(headings().map((n: Any) => `${n.fontName.family} ${n.fontName.style}`))];
  expect(fonts()).toEqual(["JetBrains Mono Bold"]);
  const other: Kit = JSON.parse(JSON.stringify(kit).replaceAll("JetBrains Mono", "Fern Sans").replaceAll('"value":700', '"value":600'));
  expect((await said(other)).filter((says) => says.includes("heading"))).toEqual(["The page's headings: font goes from JetBrains Mono Bold to Fern Sans Semibold"]);
  await draw(other);
  expect([fonts(), await plan(other)]).toEqual([["Fern Sans Semibold"], []]);
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  headings()[0].fontName = { family: "Inter", style: "Regular" };
  const [{ what, says }, ...more] = await plan(other);
  expect([what, more]).toEqual(["by hand", []]);
  expect(says).toMatch(/: font was changed by hand from Fern Sans Semibold to Inter Regular$/);
  await draw(other);
  expect([fonts(), await plan(other)]).toEqual([["Fern Sans Semibold"], []]);
});

test("one word of the plugin's in another size, or underlined, is said as a change by hand and put right", async () => {
  open();
  await draw(kit);
  const heading = (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === "chip/heading");
  const size = heading.fontSize;
  heading.setRangeFontSize(0, 2, 40);
  expect(await said(kit)).toEqual([`Chip: its heading: font size was changed by hand from ${size} to different values`]);
  await draw(kit);
  expect([heading.fontSize, await plan(kit)]).toEqual([size, []]);
  heading.setRangeTextDecoration(0, 2, "UNDERLINE");
  expect(await said(kit)).toEqual(["Chip: its heading: decoration was changed by hand from none to different values"]);
});
