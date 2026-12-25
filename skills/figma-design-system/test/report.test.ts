import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { reportOf, roomFor, write } from "../scripts/generate.mjs";
import type { Kit, Layer } from "../scripts/kit-format.mjs";

const layer = (name: string, more: Partial<Layer> = {}): Layer => ({ name, kind: "frame", fields: {}, ...more });
const kit = (tree: Layer, skipped: Kit["skipped"] = [], chosenFonts: string[] = []) =>
  ({
    commit: "4de22d02d4",
    chosenFonts,
    variables: [{}, {}],
    skipped,
    components: [{ name: "Card", variants: (["Light", "Dark"] as const).map((Theme) => ({ look: { Theme }, tree })) }],
  }) as unknown as Kit;

test("the report says what couldn't be drawn in any layer, however deep, once for looks that share it", () => {
  const deep = layer("card", {
    note: "It has a picture or a gradient behind it, which isn't drawn.",
    layers: [layer("body", { kind: "slot", layers: [layer("badge", { note: "It has a shadow, which isn't drawn (0 1px 2px)." })] })],
  });
  expect(reportOf(kit(deep))).toEqual([
    "2 variables, 1 part in 2 looks, from 4de22d02d4.",
    "Card: It has a picture or a gradient behind it, which isn't drawn.",
    "Card, badge: It has a shadow, which isn't drawn (0 1px 2px).",
  ]);
});

test("a note in a copy's slot is said too, and each token that isn't a variable, with its reason", () => {
  const copy = layer("frame", { layers: [layer("bar", { kind: "copy", of: "bar", slots: { Body: [layer("tag", { note: "Its line isn't solid; it is drawn solid." })] } })] });
  expect(reportOf(kit(copy, [{ from: "--fluid", css: "--fluid", reason: "Figma can't work out calc(100% - 2rem)." }]))).toEqual([
    "2 variables, 1 part in 2 looks, from 4de22d02d4.",
    "--fluid isn't a variable: Figma can't work out calc(100% - 2rem).",
    "Card, tag: Its line isn't solid; it is drawn solid.",
  ]);
});

test("a token with no CSS name is called by its place in the project's tokens", () => {
  const nameless = { from: "layout.gutters.0.from", css: null, reason: "The width itself is in the names." };
  expect(reportOf(kit(layer("card"), [nameless]))).toContain("layout.gutters.0.from isn't a variable: The width itself is in the names.");
});

test("the fonts a person chose are said, since the code names others", () => {
  expect(reportOf(kit(layer("card"), [], ["Inter", "Roboto Mono"]))).toEqual([
    "2 variables, 1 part in 2 looks, from 4de22d02d4.",
    "Drawn in Inter and Roboto Mono, chosen in place of fonts that come with a computer.",
  ]);
});

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "kit-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A kit with these pictures, each holding its own name. */
const made = (...names: string[]) => ({
  kit: { format: 1, components: [{ variants: names.map((n) => ({ picture: `pictures/${n}.png` })) }] } as unknown as Kit,
  pictures: new Map(names.map((n) => [`pictures/${n}.png`, Buffer.from(n)])),
});
const files = (at: string) => (readdirSync(at, { recursive: true }) as string[]).sort();

test("a kit takes the place of the last one, and its old pictures go", () => {
  const out = join(folder, "new", "kit");
  write(out, made("a", "b"));
  write(out, made("b", "c"));
  expect(files(out)).toEqual(["kit.json", "pictures", "pictures/b.png", "pictures/c.png"]);
  expect(files(join(folder, "new")).filter((f) => !f.startsWith("kit"))).toEqual([]);
  expect(JSON.parse(readFileSync(join(out, "kit.json"), "utf8")).components[0].variants).toHaveLength(2);
});

test("a folder with other work in it is refused, by name, and nothing in it is touched", () => {
  mkdirSync(join(folder, "pictures"));
  writeFileSync(join(folder, "pictures", "holiday.png"), "mine");
  writeFileSync(join(folder, "notes.md"), "mine");
  expect(() => roomFor(folder)).toThrow(/other files.*notes\.md.*"out"/);
  expect(() => write(folder, made("a"))).toThrow(/other files/);
  expect(files(folder)).toEqual(["notes.md", "pictures", "pictures/holiday.png"]);
  writeFileSync(join(folder, "kit.json"), '{"name":"another kind of kit"}');
  expect(() => roomFor(folder)).toThrow(/other files/);
});

test("what a person put beside a kit, or among its pictures, stays", () => {
  write(folder, made("a"));
  writeFileSync(join(folder, "pictures", "holiday.png"), "mine");
  writeFileSync(join(folder, "notes.md"), "mine");
  write(folder, made("b"));
  expect(files(folder)).toEqual(["kit.json", "notes.md", "pictures", "pictures/b.png", "pictures/holiday.png"]);
});

test("a kit that names a file outside its folder can't have it deleted", () => {
  write(join(folder, "kit"), made("a"));
  writeFileSync(join(folder, "mine.png"), "mine");
  const old = JSON.parse(readFileSync(join(folder, "kit", "kit.json"), "utf8"));
  old.components[0].variants[0].picture = "pictures/../../mine.png";
  writeFileSync(join(folder, "kit", "kit.json"), JSON.stringify(old));
  write(join(folder, "kit"), made("b"));
  expect(readFileSync(join(folder, "mine.png"), "utf8")).toBe("mine");
});

test("an empty folder is used, whatever the computer keeps in it for itself", () => {
  writeFileSync(join(folder, ".DS_Store"), "");
  expect(() => roomFor(folder)).not.toThrow();
  write(folder, made("a"));
  expect(files(folder)).toContain("kit.json");
});

test("a folder the kit can't be written in is refused before anything is measured, though it isn't there yet", () => {
  chmodSync(folder, 0o500);
  expect(() => write(join(folder, "figma", "kit"), made("a"))).toThrow();
  expect(() => roomFor(join(folder, "figma", "kit"))).toThrow(/can't be written.*"out"/s);
});

test("looks of a part that came out the same are said: one of them may never have been set up", () => {
  const looks = (["Light", "Dark"] as const).flatMap((Theme) => ["Rest", "Hover", "Focus"].map((State) => ({ look: { Theme, State }, size: { width: 60, height: 36 }, tree: layer("button", State === "Focus" ? { note: "It has a ring." } : {}) })));
  const two = { ...kit(layer("card")), components: [{ name: "Button", variants: looks }] } as unknown as Kit;
  expect(reportOf(two)).toContain("Button: Theme=Light, State=Rest and Theme=Light, State=Hover came out the same. If they shouldn't, look at the part's \"states\" and \"story\".");
});
