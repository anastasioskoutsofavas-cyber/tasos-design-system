// A project that isn't this one, from its stylesheet to its drawing: names, units and a dark theme the skill and the
// plugin have never met, and none of the marks this repository puts on its parts.
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../src/check.ts";
import { draw, plan } from "../src/draw.ts";
import { standIn } from "./figma.ts";
import { generate, reportOf } from "../../../skills/figma-design-system/scripts/generate.mjs";
import { checkKit, lookName, type Kit, type Layer } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { serve } from "../../../skills/figma-design-system/test/other-project/serve.mjs";
import settings from "../../../skills/figma-design-system/test/other-project/settings.mjs";

test.describe.configure({ mode: "serial" });

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
let folder: string;
let made: Awaited<ReturnType<typeof generate>>;
let kit: Kit;

test.beforeAll(async () => {
  // A repository of its own, with a commit to name; Playwright is found through it, as in anyone's project.
  folder = mkdtempSync(join(tmpdir(), "fern-"));
  cpSync(here("../../../skills/figma-design-system/test/other-project/src"), join(folder, "src"), { recursive: true });
  symlinkSync(here("../../../node_modules"), join(folder, "node_modules"));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fern", "-c", "user.email=fern@example.com", ...args], { cwd: folder });
  git("init", "-q");
  git("add", "src");
  git("commit", "-qm", "Fern");
  const site = await serve();
  try {
    made = await generate({ ...settings, folder, storybook: site.address });
  } finally {
    site.close();
  }
  kit = made.kit;
});
test.afterAll(() => rmSync(folder, { recursive: true, force: true }));

const look = (key: string, name: string) => kit.components.find((c) => c.key === key)!.variants.find((v) => lookName(v.look) === name)!;
const inside = (tree: Layer, name: string) => tree.layers!.find((l) => l.name === name)!;

test("its kit can be drawn: two parts in six looks, each with a picture", () => {
  expect(checkKit(kit, "fern")).toEqual([]);
  expect(kit.components.map((c) => [c.name, c.variants.length])).toEqual([["Button", 4], ["Card", 2]]);
  expect(made.pictures.size).toBe(6);
});

test("a font the examples name but don't load stops the kit: its sizes would be another font's", async () => {
  const site = await serve({ fonts: false });
  try {
    await expect(generate({ ...settings, folder, storybook: site.address })).rejects.toThrow(/^Button, Theme=Light, Size=Small: label names Nunito Sans, but the browser drew it in .+\. Load the font in your examples/);
  } finally {
    site.close();
  }
});

test("a font that comes with a computer is drawn in the one a person chose, and all else is as if the code named it", async () => {
  const site = await serve({ tokens: (css) => css.replace('"Nunito Sans", system-ui', "system-ui") });
  const make = (more = {}) => generate({ ...settings, ...more, folder, storybook: site.address });
  try {
    await expect(make()).rejects.toThrow(/^Button, Theme=Light, Size=Small: label can't be drawn\. system-ui comes with a computer.*fonts: \{ "sans-serif"/);
    await expect(make({ fonts: { sans: "Nunito Sans" } })).rejects.toThrow(/^"fonts" in the settings has "sans"/);
    const { kit: chosen } = await make({ fonts: { "sans-serif": "Nunito Sans", monospace: "Never Used" } });
    expect(chosen.chosenFonts).toEqual(["Nunito Sans"]);
    expect(reportOf(chosen)).toContain("Drawn in Nunito Sans, chosen in place of fonts that come with a computer.");
    Object.assign(globalThis, { figma: standIn({ fonts: ["Nunito Sans Regular", "Nunito Sans Bold"] }).figma });
    await draw(chosen);
    expect(await plan(chosen)).toEqual([]);
    expect((await check(chosen)).unexplained).toEqual([]);
    const font = (k: Kit) => k.variables.find((v) => v.key === "Size and type/font-ui")!;
    expect(font(chosen)).toMatchObject({ value: "Nunito Sans", code: "system-ui, sans-serif", about: expect.stringContaining("Nunito Sans, chosen") });
    Object.assign(font(chosen), { code: font(kit).code, about: font(kit).about });
    expect({ ...chosen, chosenFonts: [] }).toEqual(kit);
  } finally {
    site.close();
  }
});

test("a stop says what to do: no Storybook, an address that isn't one, and a story it doesn't have", async () => {
  const site = await serve();
  const at = (storybook: string, more = {}) => expect(generate({ ...settings, ...more, folder, storybook })).rejects;
  try {
    await at(site.address, { parts: [{ ...settings.parts[0], story: "forms-button--gone" }] }).toThrow(/forms-button--gone, isn't in the Storybook\.\n.*Storybook at http.*running/);
    await at(`${site.address}nothing/`).toThrow(/isn't a Storybook/);
  } finally {
    site.close();
  }
  await at(site.address).toThrow(/^No Storybook is running at http.*Start it/);
});

test("a folder of other files stops the kit before anything is measured", async () => {
  await expect(generate({ ...settings, folder, out: join(folder, "src"), storybook: "http://127.0.0.1:1/" })).rejects.toThrow(/other files/);
});

test("a dark theme that changes nothing stops the kit: its dark half would be the light one again", async () => {
  const site = await serve();
  try {
    await expect(generate({ ...settings, dark: { class: "dark" }, folder, storybook: site.address })).rejects.toThrow(/^No colour changes when the dark theme is turned on with class="dark"/);
    const own = () => ({ variables: kit.variables.map((v) => (v.collection === "Colour dark" ? { ...v, value: kit.variables.find((l) => l.collection === "Colour light" && l.name === v.name)!.value } : v)), skipped: [] });
    await expect(generate({ ...settings, tokens: own, folder, storybook: site.address })).rejects.toThrow(/^No colour changes/);
  } finally {
    site.close();
  }
});

test("a token that names another is a link, in each theme to its own", () => {
  const value = (key: string) => kit.variables.find((v) => v.key === key)?.value;
  expect(value("Colour light/brand")).toEqual({ link: "Colour light/teal-600" });
  expect(value("Colour dark/brand")).toEqual({ link: "Colour dark/teal-300" });
  expect(value("Size and type/space-4")).toBe(16);
  expect(kit.skipped.map((s) => s.from)).toEqual(["--card-fluid"]);
});

test("a part is tied to the token it names, not to the one behind it", () => {
  const small = look("button", "Theme=Light, Size=Small").tree;
  expect(small.fills).toMatchObject([{ tie: "Colour light/brand" }]);
  expect(look("button", "Theme=Dark, Size=Small").tree.fills).toMatchObject([{ tie: "Colour dark/brand" }]);
  expect(small.fields).toMatchObject({ paddingLeft: { value: 16, tie: "Size and type/space-4" }, cornerRadius: { value: 6, tie: "Size and type/radius-2" } });
  expect(look("button", "Theme=Light, Size=Large").tree.fields.paddingLeft).toMatchObject({ value: 24, tie: "Size and type/space-6" });
});

test("each size has a text style of its own", () => {
  const style = (name: string) => kit.textStyles.find((s) => s.name === name)?.fields;
  expect(style("Button")).toMatchObject({ fontFamily: { value: "Nunito Sans", tie: "Size and type/font-ui" }, fontSize: { value: 14, tie: "Size and type/text-1" } });
  expect(style("Button, large")).toMatchObject({ fontSize: { value: 16, tie: "Size and type/text-2" }, lineHeight: { value: 24, tie: "Size and type/leading-2" } });
});

test("the Card's slot offers the Button and starts with one", () => {
  expect(kit.components[1].props).toContainEqual({ name: "Body", kind: "SLOT", offers: ["button"] });
  expect(inside(look("card", "Theme=Dark").tree, "body").layers).toMatchObject([{ kind: "copy", of: "button", look: { Theme: "Dark", Size: "Small" } }]);
});

test("the plugin draws it, explains it, and has nothing to do the second time", async () => {
  Object.assign(globalThis, { figma: standIn({ fonts: ["Nunito Sans Regular", "Nunito Sans Bold"] }).figma });
  await draw(kit);
  expect(await plan(kit)).toEqual([]);
  const { tied, unexplained } = await check(kit);
  expect(unexplained).toEqual([]);
  expect(tied).toBeGreaterThan(50);
});
