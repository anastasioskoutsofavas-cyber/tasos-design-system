// What a part's layout and drawings come to in Figma, however the CSS makes them; and what can't be drawn is said.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import type { Layer, TextStyle, Variable } from "../scripts/kit-format.mjs";
import { layersOf, type MapLayer } from "../scripts/parts.mjs";
import { readTokens } from "../scripts/read-tokens.mjs";
import { tiesOf } from "../scripts/ties.mjs";

const dark = { class: "dark" };
const TOKENS = ":root{--ink:#111111;--red:#cc0000;--paper:#ffffff;--gap:12px;--wide:2px} .dark{--ink:#eeeeee;--paper:#000000;--red:#ff0000}";
const page = (css: string, html: string) =>
  `data:text/html,${encodeURIComponent(`<!doctype html><style>${TOKENS} *{margin:0;box-sizing:border-box} body{font:16px/20px "Fern Sans";color:var(--ink)} ${css}</style>${html}`)}`;

let browser: Awaited<ReturnType<typeof openBrowser>>;
let variables: Variable[];
test.beforeAll(async () => {
  browser = await openBrowser();
  ({ variables } = await readTokens(browser, [{ url: page("", '<i class="it"></i>'), root: ".it" }], dark));
});
test.afterAll(() => browser.close());

const show = (css: string, html: string) => browser.show(page(css, html), { root: ".it", dark });
const box = async (css: string, html: string) => tiesOf(await show(css, html), ".it", "frame", variables, "Light");
const two = '<div class="it"><p>One</p><p>Two</p></div>';
const values = (fields: Record<string, { value: unknown }>, ...names: string[]) => names.map((n) => fields[n]?.value);
const LAID = ["layoutMode", "primaryAxisAlignItems", "counterAxisAlignItems", "itemSpacing"];

/** A part drawn from its map. Its font isn't loaded here, so its words are left out of what is measured. */
async function drawn(css: string, html: string, layers: MapLayer[]) {
  const styles = new Map<string, TextStyle>();
  const tree = await layersOf({
    page: await show(css, html), root: ".it", look: { Theme: "Light" }, variables, styles, over: 0,
    map: { key: "it", name: "It", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "it", kind: "frame", layers } },
  });
  return { tree, styles, layer: (name: string) => tree.layers?.find((l) => l.name === name) as Layer };
}

test("blocks under one another are a column, with the margin between them as its gap", async () => {
  const m = await box("p+p{margin-top:var(--gap)}", two);
  expect(values(m.fields, ...LAID)).toEqual(["VERTICAL", "MIN", "MIN", 12]);
  expect(m.fields.itemSpacing.tie).toBe("Size and type/gap");
  expect(m.notes).toEqual([]);
});

test("a grid of one row is a row, and one that puts its only thing in the middle does so in Figma", async () => {
  expect(values((await box(".it{display:grid;grid-template-columns:auto auto;column-gap:var(--gap)}", two)).fields, ...LAID)).toEqual(["HORIZONTAL", "MIN", "MIN", 12]);
  const m = await box(".it{display:grid;place-items:center;width:80px;height:60px} b{width:20px;height:20px}", '<div class="it"><b></b></div>');
  expect(values(m.fields, ...LAID)).toEqual(["HORIZONTAL", "CENTER", "CENTER", undefined]);
});

test("a button's words are in its middle, as the browser puts them", async () => {
  const m = await box(".it{display:block;width:200px;height:60px;border:0;padding:0;font:inherit}", '<button class="it">Go</button>');
  expect(values(m.fields, "primaryAxisAlignItems", "counterAxisAlignItems")).toEqual(["CENTER", "CENTER"]);
  const end = await box(".it{width:200px;text-align:right}", '<div class="it">Go</div>');
  expect(values(end.fields, "primaryAxisAlignItems", "counterAxisAlignItems")).toEqual(["MAX", "MIN"]);
});

test("margins inside a flex row that make its gaps are its gap", async () => {
  const m = await box(".it{display:flex} p+p{margin-left:var(--gap)}", two);
  expect(m.fields.itemSpacing).toMatchObject({ value: 12, tie: "Size and type/gap" });
  expect(m.notes).toEqual([]);
});

for (const [what, css, html, says] of [
  ["a row that runs over", ".it{display:flex;flex-wrap:wrap;width:100px} p{width:60px}", two, /more than one line/],
  ["a row turned round", ".it{display:flex;flex-direction:row-reverse}", two, /turned round/],
  ["gaps that differ", ".it{display:flex;flex-direction:column;gap:4px} i{height:4px;display:block} i+p{margin-top:20px}", '<div class="it"><p>One</p><p>Two</p><i></i><p>Three</p></div>', /gaps.*differ/],
  ["things over one another", ".it{display:grid} p{grid-area:1/1}", two, /neither a row nor a column/],
  ["a turn", ".it{transform:rotate(4deg)}", two, /transform/],
] as const) {
  test(`${what} is said`, async () => {
    expect((await box(css, html)).notes.join(" ")).toMatch(says);
  });
}

test("a layer taken out of the row is said, unless the map says where it stands", async () => {
  const css = ".it{position:relative;display:flex} b,i{position:absolute;top:4px;right:4px;width:8px;height:8px;background:var(--red)}";
  const { layer, tree } = await drawn(css, '<div class="it"><b></b><i></i></div>', [{ name: "badge", kind: "frame", at: "b" }, { name: "mark", kind: "frame", at: "i", place: "centred" }]);
  expect(layer("badge").note).toMatch(/place of its own/);
  expect([layer("mark").note, tree.note]).toEqual([undefined, undefined]);
});

test("a drawing coloured on its pieces, not on itself, has their colours", async () => {
  const p = await show(".it{width:12px;height:12px} .it path{fill:none;stroke:var(--red);stroke-width:2;stroke-linecap:round}", '<svg class="it" viewBox="0 0 24 24"><path d="M0 0L24 24"/><path d="M0 24L24 0"/></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect([m.fills, m.strokes.map((s) => s.tie)]).toEqual([[], ["Colour light/red"]]);
  expect(m.fields.strokeWeight.value).toBe(1);
  expect(m.path).toContain('stroke-linecap="round"');
  expect(m.notes).toEqual([]);
});

test("a drawing with its colours in its markup keeps none there: the kit gives them once", async () => {
  const p = await show(".it{color:var(--red)}", '<svg class="it" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke="currentColor" d="M0 0L24 24"/></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect(m.strokes[0].tie).toBe("Colour light/red");
  expect(m.path).not.toMatch(/ (fill|stroke|stroke-width)="/);
});

test("a piece nobody sees is left out", async () => {
  const p = await show("", '<svg class="it" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M0 0h24v24H0z" fill="none"/><path d="M4 4h9v9z"/></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect(m.fills[0].tie).toBe("Colour light/ink");
  expect(m.path).not.toContain("M0 0h24v24H0z");
});

test("a drawing in several colours is drawn in them, tied to none, and that is said", async () => {
  const p = await show(".a{fill:var(--red)} .b{fill:none;stroke:hsl(0 0% 0%);stroke-width:3}", '<svg class="it" width="24" height="24" viewBox="0 0 24 24"><path class="a" d="M0 0h9v9z"/><path class="b" d="M4 4h9v9z"/></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect([m.painted, m.fills, m.strokes, m.fields.strokeWeight]).toEqual([true, [], [], undefined]);
  expect(m.path).toMatch(/fill="rgb\(204, 0, 0\)"/);
  expect(m.path).toMatch(/stroke="rgb\(0, 0, 0\)" stroke-width="3"/);
  expect(m.notes.join()).toMatch(/several colours/);
});

test("capitals and the space between letters are part of the type", async () => {
  const p = await show(".it{text-transform:uppercase;letter-spacing:1px}", '<div class="it">Words</div>');
  expect((await tiesOf(p, ".it", "text", variables, "Light")).fields).toMatchObject({ textCase: { value: "UPPER" }, letterSpacing: { value: 1 } });
});

test("words on several lines end where the browser ends them, and italics are said", async () => {
  const words = async (css: string) => tiesOf(await show(css, '<div class="it">Several words here</div>'), ".it", "text", variables, "Light");
  expect((await words(".it{font-style:italic}")).notes.join()).toMatch(/italic/);
  const lines = await words(".it{width:80px;padding:0 10px;text-align:center}");
  expect(lines.fields).toMatchObject({ width: { value: 60, plain: "where its lines end" }, textAlignHorizontal: { value: "CENTER" } });
  const one = await words("");
  expect([one.notes, one.fields.width]).toEqual([[], undefined]);
});
