// What a part's layout and drawings come to in Figma, however the CSS makes them; and what can't be drawn is said.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import type { Layer, TextStyle, Variable } from "../scripts/kit-format.mjs";
import { declarations } from "../scripts/measure.mjs";
import { layersOf, lostIn, type MapLayer, type PartMap } from "../scripts/parts.mjs";
import { placeOf } from "../scripts/places.mjs";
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

/** A font under the name the words here have, for the tests that draw them. */
const font = () => `@font-face{font-family:"Fern Sans";src:url(data:font/woff2;base64,${readFileSync(new URL("../../../website/src/fonts/jetbrains-mono-latin-700.woff2", import.meta.url)).toString("base64")})}`;

/** A part drawn from its map. Its font isn't loaded here, so its words are left out of what is measured. */
async function drawn(css: string, html: string, layers: MapLayer[], parts: PartMap[] = []) {
  const styles = new Map<string, TextStyle>();
  const tree = await layersOf({
    page: await show(css, html), look: { Theme: "Light" }, variables, styles, parts,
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
  ["gaps that differ in a row that is spread", ".it{display:flex;justify-content:space-between;width:200px} i{width:20px;height:8px} i:first-child{margin-right:30px}", '<div class="it"><i></i><i></i><i></i></div>', /gaps.*differ/],
  ["an arrow made of a box's own lines", ".it{width:0;height:0;border:6px solid transparent;border-top-color:var(--red)}", '<div class="it"></div>', /arrow/],
  ["a corner that is an oval", ".it{border-radius:20px/8px}", two, /oval/],
  ["a list box's own arrow", ".it{font:10px/12px 'Fern Sans'}", '<select class="it"><option>One</option></select>', /arrow/],
  ["a field the browser fills in its own way", ".it{font:10px/12px 'Fern Sans'}", '<input class="it" type="date" value="2026-01-02">', /browser draws it itself/],
  ["a turn", ".it{transform:rotate(4deg)}", two, /transform/],
] as const) {
  test(`${what} is said`, async () => {
    expect((await box(css, html)).notes.join(" ")).toMatch(says);
  });
}

/** Where a layer stands: its place, and each distance it keeps. */
const stands = (l: Layer) => ({ place: l.place, ...Object.fromEntries(["left", "right", "middleX", "top", "bottom", "middleY"].flatMap((f) => (l.fields[f] ? [[f, l.fields[f].value]] : []))) });

for (const [what, css, where] of [
  ["a corner", "top:4px;right:6px", { right: 7, top: 5 }],
  ["the bottom, and past it", "bottom:-3px;left:10%", { left: 20.8, bottom: -2 }],
  ["every side", "inset:2px 0;width:auto;height:auto", { left: 1, right: 1, top: 3, bottom: 3 }],
  ["the middle, moved back by half of itself", "left:50%;top:50%;transform:translate(-50%,-50%)", { middleX: 0, middleY: 0 }],
  ["the middle, by its margins", "inset:0;margin:auto", { middleX: 0, middleY: 0 }],
  ["its full width", "left:0;width:100%;bottom:0", { left: 1, right: 1, bottom: 1 }],
  ["both sides, by a share of it", "left:10%;right:10%;width:auto;top:0", { left: 20.8, right: 20.8, top: 1 }],
  ["the end of it, outside", "left:100%;top:0", { right: -7, top: 1 }],
  ["no side at all", "", { left: 11, top: 6 }],
] as const) {
  test(`a layer with a place of its own keeps its distance from ${what}`, async () => {
    const { layer, tree } = await drawn(`.it{position:relative;display:flex;box-sizing:border-box;width:200px;height:60px;border:1px solid var(--ink);padding:5px 10px} b{position:absolute;width:8px;height:8px;background:var(--red);${css}}`, '<div class="it"><b></b></div>', [{ name: "mark", kind: "frame", at: "b", fill: true }]);
    expect(stands(layer("mark"))).toEqual({ place: "own", ...where });
    for (const f of Object.keys(where)) expect(layer("mark").fields[f].plain).toMatch(/Figma can't tie a layer's place$/);
    expect([layer("mark").fields.layoutSizingHorizontal, layer("mark").note, tree.note]).toEqual([undefined, undefined, undefined]);
  });
}

test("where its CSS says it stands is named, and a map can still put it in the middle or in the row", async () => {
  const css = ".it{position:relative;display:flex;width:90px;height:40px} b,i,u{position:absolute;inset-block-start:var(--gap);right:4px;width:8px;height:8px}";
  const { layer } = await drawn(css, '<div class="it"><b></b><i></i><u></u></div>', [{ name: "badge", kind: "frame", at: "b" }, { name: "mark", kind: "frame", at: "i", place: "centred" }, { name: "line", kind: "frame", at: "u", place: "row" }]);
  expect([layer("badge").fields.right.plain, layer("badge").fields.top.plain]).toEqual(["right: 4px. Figma can't tie a layer's place", "inset-block-start: var(--gap). Figma can't tie a layer's place"]);
  expect([stands(layer("mark")), layer("mark").note]).toEqual([{ place: "centred" }, undefined]);
  expect([stands(layer("line")), layer("line").note]).toEqual([{ place: "row" }, undefined]);
});

test("a layer whose wrapper is out of the row stands where the wrapper puts it", async () => {
  const css = ".it{position:relative;display:flex;width:90px;height:40px} .end{position:absolute;right:0;top:0;padding:3px} .over{position:absolute;inset:0;display:flex;align-items:center;justify-content:center} b{display:block;width:8px;height:8px}";
  const at = async (wrapper: string) => stands((await drawn(css, `<div class="it"><p>One</p><span class="${wrapper}"><b></b></span></div>`, [{ name: "mark", kind: "frame", at: "b" }])).layer("mark"));
  expect(await at("end")).toEqual({ place: "own", right: 3, top: 3 });
  expect(await at("over")).toEqual({ place: "own", middleX: 0, middleY: 0 });
  expect(await at("")).toEqual({ place: undefined });
});

test("a copy out of the row has its place too: where the map says it is, or found by its part's own element", async () => {
  const css = ".it{position:relative;display:flex;width:90px;height:40px} .dot{display:block;width:8px;height:8px} .corner{position:absolute;right:-2px;top:-2px}";
  const part = (key: string, root: string) => ({ key, name: key, level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root, props: [], tree: { name: key, kind: "frame" } }) as PartMap;
  const copy = (name: string, of = "dot", at?: string) => ({ name, kind: "copy", of, ...(at ? { at } : {}) }) as MapLayer;
  // The first dot is the box's own, not one of what holds it.
  const html = '<div class="it"><u class="box"><i class="dot"></i></u><i class="dot"></i><i class="dot corner"></i></div>';
  const parts = [part("dot", ".dot"), part("box", ".box")];
  const { layer } = await drawn(css, html, [copy("box", "box"), copy("first"), copy("second")], parts);
  expect(["box", "first", "second"].map((n) => stands(layer(n)))).toEqual([{ place: undefined }, { place: undefined }, { place: "own", right: -2, top: -2 }]);
  expect(stands((await drawn(css, html, [copy("only", "dot", ".corner")], parts)).layer("only"))).toEqual({ place: "own", right: -2, top: -2 });
});

test("words with a place of their own stand by their line, and end where their box does when they break or are cut short", async () => {
  const at = async (css: string, words: string) => {
    const { layer } = await drawn(`.it{position:relative;width:100px;height:90px} b{position:absolute;font:400 16px/30px sans-serif;${css}}`, `<div class="it"><b>${words}</b></div>`, [{ name: "words", kind: "frame", at: "b" }]);
    return stands(layer("words"));
  };
  // The font of a layer of words has to be loaded, so their place is asked for without drawing them.
  const words = async (css: string, text: string) => {
    const p = await show(`.it{position:relative;width:100px;height:90px} b{position:absolute;font:400 16px/30px sans-serif;${css}}`, `<div class="it"><b>${text}</b></div>`);
    const { fields = {} } = await placeOf(p, { find: ".it b", box: ".it", root: ".it", words: true });
    return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.value]));
  };
  expect(await at("left:0;right:0;top:4px;padding:2px 6px", "One")).toEqual({ place: "own", left: 0, right: 0, top: 4 });
  // Its padding isn't the words'.
  expect(await words("left:0;top:4px;padding:2px 6px", "One")).toEqual({ left: 6, top: 6 });
  expect(await words("left:0;right:0;top:4px;text-align:center", "One")).toEqual({ middleX: 0, top: 4 });
  expect(await words("left:0;right:0;bottom:4px;padding:0 6px", "Words on more lines than one")).toMatchObject({ left: 6, right: 6, bottom: 4 });
  expect(await words("left:0;right:0;top:0;padding:0 6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis", "Words that are cut short")).toEqual({ left: 6, right: 6, top: 0 });
});

test("a layer in a box that stands in a line of text is measured from the line", async () => {
  const [css, html] = [".it{position:relative;line-height:40px;padding:0 5px} b{position:absolute;right:2px;top:0;width:8px;height:8px}", '<p><a class="it">Words<b></b></a></p>'];
  const { layer, tree } = await drawn(css, html, [{ name: "mark", kind: "frame", at: "b" }]);
  // The line is all there is in its paragraph.
  const p = await show(css, html);
  const [line, mark] = await Promise.all(["p", "b"].map((s) => p.locator(s).boundingBox()));
  expect([line!.height, mark!.y - line!.y > 5]).toEqual([40, true]);
  expect(stands(layer("mark"))).toEqual({ place: "own", right: 2, top: mark!.y - line!.y });
  expect(tree.note).toBe('Its map leaves out "Words": no layer draws that.');
});

test("words kept to both sides stand in the room between them as the browser has them", async () => {
  const { layer } = await drawn(`${font()} .it{position:relative;width:100px;height:40px} b{position:absolute;left:4px;right:6px;top:0;font:700 10px/12px "Fern Sans";text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}`, '<div class="it"><b>One</b></div>', [{ name: "words", kind: "text", at: "b", style: "Small", fill: true }]);
  expect(stands(layer("words"))).toEqual({ place: "own", left: 4, right: 6, top: 0 });
  expect([layer("words").fields.textAlignHorizontal.value, layer("words").fields.layoutSizingHorizontal]).toEqual(["CENTER", undefined]);
});

test("a layer in a box that the browser doesn't draw has nothing to be measured from: it is drawn in the row, and says so", async () => {
  const { tree } = await drawn(".it{position:relative;width:90px;height:40px} .none{display:contents} b{position:absolute;right:0;top:0;width:8px;height:8px}", '<div class="it"><div class="none"><b></b></div></div>', [{ name: "holds", kind: "frame", at: ".none", bare: true, layers: [{ name: "mark", kind: "frame", at: ".none b" }] }]);
  const [mark] = tree.layers![0].layers!;
  expect(stands(mark)).toEqual({ place: undefined });
  expect(mark.note).toMatch(/place of its own.*drawn in the row/);
});

test("a place set on the element itself is named, and never one of the elements round it", async () => {
  const css = ".it{position:relative;left:0;top:0;width:90px;height:40px} b{position:absolute;width:8px;height:8px}";
  const { layer } = await drawn(css, '<div class="it"><b style="left: 12px; width: 9px"></b></div>', [{ name: "mark", kind: "frame", at: "b" }]);
  expect([layer("mark").fields.left.plain, layer("mark").fields.top.plain]).toEqual(["left: 12px. Figma can't tie a layer's place", "measured where it is drawn. Figma can't tie a layer's place"]);
  expect(layer("mark").fields.width).toEqual({ value: 9, plain: "width: 9px" });
});

for (const [css, says] of [
  ["translate:1rem", "translate: 1rem"],
  ["transform:translateX(16px)", "transform: translateX(16px)"],
  ["position:relative;left:16px", "left: 16px"],
  ["position:relative;inset-inline-end:-16px", "inset-inline-end: -16px"],
]) {
  test(`a thumb that ${says} moves along its track stands where that puts it`, async () => {
    const track = ".it{display:flex;align-items:center;box-sizing:border-box;width:36px;height:20px;border:1px solid var(--ink);padding:2px} b{display:block;width:14px;height:14px}";
    const { layer, tree } = await drawn(`${track} b{${css}}`, '<div class="it"><b></b></div>', [{ name: "thumb", kind: "frame", at: "b", fill: true }]);
    expect(stands(layer("thumb"))).toEqual({ place: "own", left: 19, middleY: 0 });
    expect([layer("thumb").fields.left.plain, layer("thumb").fields.middleY.plain]).toEqual([`${says}. Figma can't tie a layer's place`, "measured where it is drawn. Figma can't tie a layer's place"]);
    expect([layer("thumb").note, layer("thumb").fields.layoutSizingHorizontal, tree.note, tree.fields.paddingLeft.value]).toEqual([undefined, undefined, undefined, 2]);
  });
}

test("one that is moved beside others, or in a box as big as what it holds, is drawn where it was before that, and says so", async () => {
  const css = ".it{display:flex;gap:4px} b,i{display:block;width:8px;height:8px} .up{position:relative;top:-3px;left:5px}";
  const both: MapLayer[] = [{ name: "first", kind: "frame", at: "b" }, { name: "second", kind: "frame", at: "i" }];
  const row = await drawn(css, '<div class="it"><b class="up"></b><i></i></div>', both);
  expect([stands(row.layer("first")), stands(row.layer("second"))]).toEqual([{ place: undefined }, { place: undefined }]);
  expect(row.layer("first").note).toBe("Its CSS moves it (left: 5px, top: -3px); it is drawn where it was before that.");
  // The space between them is the row's, not what the move left.
  expect([row.layer("second").note, row.tree.note, row.tree.fields.itemSpacing.value]).toEqual([undefined, undefined, 4]);
  const alone = await drawn(css, '<div class="it"><b class="up"></b></div>', both.slice(0, 1));
  expect([stands(alone.layer("first")), alone.layer("first").note]).toEqual([{ place: undefined }, expect.stringMatching(/moves it/)]);
  const said = await drawn(css, '<div class="it"><b class="up"></b></div>', [{ ...both[0], place: "row" }]);
  expect([stands(said.layer("first")), said.layer("first").note]).toEqual([{ place: "row" }, undefined]);
  // Beside one that is out of the row it is alone in it.
  const beside = await drawn(`${css} .it{position:relative;width:60px;height:20px} i{position:absolute;right:0;top:0}`, '<div class="it"><b class="up"></b><i></i></div>', both);
  expect([stands(beside.layer("first")), stands(beside.layer("second"))]).toEqual([{ place: "own", left: 5, top: -3 }, { place: "own", right: 0, top: 0 }]);
});

const PADDING = ["paddingLeft", "paddingRight", "paddingTop", "paddingBottom"];

test("the margins of the first and the last thing in a row are room at its ends", async () => {
  const icon = await box(".it{display:flex;padding:0 12px} b,i{width:8px;height:8px} b{margin-left:-4px} i{margin:0 6px 0 3px}", '<div class="it"><b></b><i></i></div>');
  expect(values(icon.fields, ...PADDING, "itemSpacing")).toEqual([8, 18, undefined, undefined, 3]);
  expect([icon.fields.paddingLeft.plain, icon.notes]).toEqual(["with a margin of what it holds: padding: 0 12px", []]);
  // A column whose things all have it at their sides too. Alone, it is the token's.
  const column = await box(".it{display:flex;flex-direction:column} p{margin:var(--gap)}", two);
  expect(values(column.fields, ...PADDING, "itemSpacing")).toEqual([12, 12, 12, 12, 24]);
  expect([...PADDING.map((p) => column.fields[p].tie), column.notes]).toEqual([...PADDING.map(() => "Size and type/gap"), []]);
});

test("so are those of blocks, where the page has them inside the box", async () => {
  const margins = "p{margin:8px 5px}";
  const inside = await box(`.it{overflow:hidden} ${margins}`, two);
  expect(values(inside.fields, ...LAID, ...PADDING)).toEqual(["VERTICAL", "MIN", "MIN", 8, 5, 5, 8, 8]);
  // Those above and below go through a box with no edge of its own.
  expect(values((await box(margins, two)).fields, ...PADDING)).toEqual([5, 5, undefined, undefined]);
  const full = await box(".it{padding:16px} p{margin:0 -16px -4px}", '<div class="it"><p>One</p></div>');
  expect([values(full.fields, ...PADDING), full.notes]).toEqual([[undefined, undefined, 16, 12], []]);
  // In a box with a height of its own, only the margin under the last is, not all that is left there.
  expect(values((await box(`.it{overflow:hidden;height:200px} ${margins}`, two)).fields, ...PADDING, "primaryAxisAlignItems")).toEqual([5, 5, 8, 8, "MIN"]);
  // As tall as what it holds, all that is left is some margin's, or the line's that they stand in.
  const deep = await box(".it{overflow:hidden} p{margin:8px 0 6px}", '<div class="it"><div><p>One</p></div></div>');
  expect([values(deep.fields, ...PADDING), deep.fields.paddingTop.plain, deep.notes]).toEqual([[undefined, undefined, 8, 6], "how far what it holds stands from its edge", []]);
  const line = await box(".it{line-height:30px} b{display:inline-block;vertical-align:middle;width:16px;height:16px}", '<div class="it"><b></b><b></b></div>');
  const { height } = (await (await show(".it{line-height:30px} b{display:inline-block;vertical-align:middle;width:16px;height:16px}", '<div class="it"><b></b><b></b></div>')).locator(".it").boundingBox())!;
  expect(Number(line.fields.paddingTop.value) + 16 + Number(line.fields.paddingBottom.value)).toBeCloseTo(height, 1);
});

test("room that is no margin's isn't padding, and margins that differ are said", async () => {
  const centred = await box(".it{display:block;width:200px;height:60px;border:0;padding:0;font:inherit}", '<button class="it">Go</button>');
  expect(values(centred.fields, ...PADDING)).toEqual([undefined, undefined, undefined, undefined]);
  for (const css of ["", ".it{display:flex;flex-direction:column}"]) {
    const m = await box(`${css} p+p{margin-left:20px}`, two);
    expect([values(m.fields, ...PADDING), m.notes]).toEqual([[undefined, undefined, undefined, undefined], [expect.stringMatching(/margins of its own/)]]);
  }
});

test("what a margin pulls out of its box is left out of the layer that loses it", async () => {
  const header = async (css: string) => {
    const { tree, layer } = await drawn(`.it{display:flex;flex-direction:column;width:200px} p{margin:-8px 0;padding:10px 16px} b{display:block;width:20px;height:20px} ${css}`, '<div class="it"><p><b></b></p><div>Two</div></div>', [{ name: "header", kind: "frame", at: "p", layers: [{ name: "mark", kind: "frame", at: "b" }] }]);
    expect(values(tree.fields, ...PADDING, "itemSpacing")).toEqual([undefined, undefined, undefined, undefined, -8]);
    return layer("header");
  };
  const cut = await header(".it{overflow:hidden} p{background:var(--red)}");
  expect([values(cut.fields, ...PADDING), cut.note]).toEqual([[16, 16, 2, 10], undefined]);
  expect(cut.fields.paddingTop.plain).toBe("without the 8px outside its box: padding: 10px 16px");
  expect(values((await header("")).fields, ...PADDING)).toEqual([16, 16, 2, 10]);
  const SAID = "A margin puts 8px of it outside its box, which isn't drawn.";
  const seen = await header("p{background:var(--red)}");
  expect([values(seen.fields, ...PADDING), seen.note]).toEqual([[16, 16, 10, 10], SAID]);
  // With a height of its own, or no padding to give up, it can't be made smaller.
  expect((await header(".it{overflow:hidden} p{height:40px}")).note).toBe(SAID);
  expect((await header(".it{overflow:hidden} p{padding:0 16px}")).note).toBe(SAID);
  // Out of what is round the part, it is the whole part all the same.
  const { tree } = await drawn(".it{margin:-8px;padding:10px;width:60px;height:40px}", '<div style="overflow:hidden"><div class="it"></div></div>', []);
  expect([values(tree.fields, ...PADDING), tree.note]).toEqual([[10, 10, 10, 10], undefined]);
});

test("a size is the whole box's, also where the CSS gives it without the padding and the border", async () => {
  const m = await box(".it{box-sizing:content-box;width:36px;min-height:20px;padding:2px 3px;border:1px solid var(--ink)}", two);
  expect(m.fields).toMatchObject({ width: { value: 44, plain: "with its padding and border: width: 36px" }, minHeight: { value: 26 } });
});

test("a line nobody sees still takes its room: as a line of no colour, or beside one that is seen, as padding", async () => {
  const none = await box(".it{border:1px solid transparent;padding:4px}", two);
  expect(none.fields).toMatchObject({ strokeWeight: { value: 1, plain: "border: 1px solid transparent" }, paddingLeft: { value: 4, plain: "padding: 4px" } });
  expect([none.strokes.map((s) => s.value.a), none.notes]).toEqual([[0], []]);
  const top = await box(".it{border:2px solid transparent;border-top-color:var(--red);padding:4px 0}", two);
  expect(values(top.fields, "strokeTopWeight", "strokeBottomWeight", "strokeWeight", ...PADDING)).toEqual([2, undefined, undefined, 2, 2, 4, 6]);
  expect([top.strokes.map((s) => s.tie), top.fields.paddingBottom.plain]).toEqual([["Colour light/red"], "with a line nobody sees: padding: 4px 0"]);
});

const FILLS = { value: "FILL", plain: "layout" };

test("a layer that grows with its box fills it, where the box has a width of its own", async () => {
  const css = "p,u,i,s,b{display:block;height:8px} u{width:20px} s{max-width:50px} b{width:50%}";
  const html = '<div class="it"><p></p><u></u><i class="dot"></i><s></s><b></b></div>';
  const dot = { key: "dot", name: "dot", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".dot", props: [], tree: { name: "dot", kind: "frame" } } as PartMap;
  const layers: MapLayer[] = [{ name: "line", kind: "frame", at: "p" }, { name: "short", kind: "frame", at: "u" }, { name: "copy", kind: "copy", of: "dot" }, { name: "stops", kind: "frame", at: "s" }, { name: "half", kind: "frame", at: "b" }];
  const across = async (more: string) => {
    const { layer } = await drawn(css + more, html, layers, [dot]);
    return layers.map(({ name }) => [layer(name).fields.layoutSizingHorizontal, layer(name).fields.width?.value]);
  };
  expect(await across(".it{width:200px;padding:0 10px}")).toEqual([[FILLS, undefined], [undefined, 20], [FILLS, undefined], [undefined, 50], [undefined, 90]]);
  // As big as what it holds, a box would have nothing to give them.
  expect((await across("")).map(([fills]) => fills)).toEqual(layers.map(() => undefined));
  const row = await drawn(".it{display:flex;width:200px} p{flex:1} b{width:20px}", '<div class="it"><p></p><b></b></div>', [{ name: "rest", kind: "frame", at: "p" }, { name: "end", kind: "frame", at: "b" }]);
  expect([row.layer("rest").fields.layoutSizingHorizontal, row.layer("end").fields.layoutSizingHorizontal]).toEqual([FILLS, undefined]);
});

test("a layer that takes what is left of its row has no width beside that, whatever its CSS lets it start from", async () => {
  for (const width of ["0", "80px"]) {
    const { layer } = await drawn(`.it{display:flex;width:200px} b{flex:1;width:${width};height:4px}`, '<div class="it"><b></b></div>', [{ name: "bar", kind: "frame", at: "b" }]);
    expect(values(layer("bar").fields, "layoutSizingHorizontal", "width", "height")).toEqual(["FILL", undefined, 4]);
  }
});

test("an outline deeper inside its box than the middle stops there, as in the browser", async () => {
  const { tree } = await drawn(".it{width:6px;height:10px;outline:2px solid var(--ink);outline-offset:-6px}", '<div class="it"></div>', []);
  expect(values(tree.layers![0].fields, "strokeWeight", "insetX", "insetY")).toEqual([2, -3, -5]);
});

test("words fill their box only where that shows: they stand in its middle or at its end", async () => {
  const words = async (css: string) => {
    const { layer } = await drawn(`${font()} .it{width:200px} p{font:700 10px/12px "Fern Sans";${css}}`, '<div class="it"><p>One</p></div>', [{ name: "words", kind: "text", at: "p", style: "Small" }]);
    return [layer("words").fields.layoutSizingHorizontal, layer("words").fields.textAlignHorizontal?.value];
  };
  expect(await words("text-align:center")).toEqual([FILLS, "CENTER"]);
  expect(await words("text-align:right")).toEqual([FILLS, "RIGHT"]);
  expect(await words("")).toEqual([undefined, undefined]);
  expect(await words("text-align:center;width:fit-content")).toEqual([undefined, undefined]);
});

test("a box with nothing in its row is as big as it is drawn: Figma would make it 100 by 100", async () => {
  const css = ".it{position:relative;display:flex;height:40px;gap:4px} i{width:1px} u{position:relative;padding:3px 9px} s{position:absolute;right:0;top:0;width:4px;height:4px} b{position:absolute;left:0;top:0;width:50%;height:100%}";
  const { tree, layer } = await drawn(css, '<div class="it"><i></i><u><s></s></u><b></b></div>', [{ name: "line", kind: "frame", at: "i" }, { name: "holder", kind: "frame", at: "u", layers: [{ name: "dot", kind: "frame", at: "u s" }] }, { name: "half", kind: "frame", at: "b" }]);
  const AS = "nothing in it makes its size: this is as it is drawn";
  const PLACED = "its place makes its size: this is as it is drawn";
  expect([layer("line").fields.width, layer("line").fields.height]).toEqual([{ value: 1, plain: "width: 1px" }, { value: 40, plain: PLACED }]);
  expect([layer("holder").fields.width, layer("holder").fields.height]).toEqual([{ value: 18, plain: AS }, { value: 40, plain: PLACED }]);
  // Out of the row, it is as tall as its two sides leave it.
  const { width } = (await (await show(css, '<div class="it"><i></i><u><s></s></u><b></b></div>')).locator("b").boundingBox())!;
  expect([layer("half").fields.width, layer("half").fields.height, layer("half").fields.bottom.value]).toEqual([{ value: width, plain: PLACED }, undefined, 0]);
  expect(tree.fields.width).toBeUndefined();
  const alone = await drawn(".it{height:12px;width:50%}", '<div style="width:300px"><div class="it"></div></div>', []);
  expect(values(alone.tree.fields, "width", "height")).toEqual([150, 12]);
});

test("a value is explained by the element's own CSS, and by what is round it only where that is passed on", async () => {
  const css = ".out{display:flex;align-items:center;gap:var(--gap);padding:3px;color:var(--red)} .it{display:flex;justify-content:flex-start}";
  const m = await box(css, '<div class="out" style="letter-spacing: 1px"><div class="it">One</div></div>');
  expect([m.fields.counterAxisAlignItems, m.fields.primaryAxisAlignItems].map((f) => [f.value, f.plain])).toEqual([["MIN", "layout: the browser's own"], ["MIN", "layout: justify-content: flex-start"]]);
  const p = await show(css, '<div class="out" style="letter-spacing: 1px"><div class="it">One</div></div>');
  const wrote = await declarations(p, ".it");
  expect(["color", "letter-spacing", "padding-left", "column-gap", "display"].map(wrote)).toEqual(["color: var(--red)", "letter-spacing: 1px", "the browser's own", "the browser's own", "display: flex"]);
});

test("a value written for the start or the end of a line is found as well as one for its left or right", async () => {
  const css = ".it{margin-inline-start:auto;padding-inline:4px;padding-block-end:3px;border-inline-end:2px solid red;border-block-width:1px;inline-size:90px;max-block-size:80px;inset-inline:5px}";
  const wrote = await declarations(await show(css, '<div class="it">One</div>'), ".it");
  expect(["margin-left", "padding-left", "padding-right", "padding-bottom", "border-right-width", "border-right-color", "border-top-width", "width", "max-height", "left"].map(wrote)).toEqual(["margin-inline-start: auto", "padding-inline: 4px", "padding-inline: 4px", "padding-block-end: 3px", "border-inline-end: 2px solid red", "border-inline-end: 2px solid red", "border-block-width: 1px", "inline-size: 90px", "max-block-size: 80px", "inset-inline: 5px"]);
});

test("a size in the markup of a drawing is its own, unless a rule gives it another", async () => {
  const p = await show(".it{width:60px} .big{height:12px}", '<div class="it"><svg class="big" width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h10"/></svg></div>');
  const wrote = await declarations(p, ".it svg");
  expect([wrote("width"), wrote("height")]).toEqual(["width: 10", "height: 12px"]);
});

test("a layer over the others comes after them, as the browser paints it, and one under them before", async () => {
  const css = ".it{position:relative;display:flex;width:90px;height:40px} b,i,u,s{width:8px;height:8px} b,i,s{position:absolute} s{z-index:-1} u{display:block} .up{position:relative}";
  const layers = ["b", "u", "i", "s"].map((at) => ({ name: at, kind: "frame", at }) as MapLayer);
  const names = async (html: string) => (await drawn(css, `<div class="it">${html}</div>`, layers)).tree.layers!.map((l) => l.name);
  expect(await names("<b></b><u></u><i></i><s></s>")).toEqual(["s", "u", "b", "i"]);
  expect(await names('<b></b><u class="up"></u><i></i><s></s>')).toEqual(["s", "b", "u", "i"]);
});

test("a layer out of the row in a slot with no element of its own is drawn in the row, and that is said", async () => {
  const css = ".it{position:relative;display:flex;width:90px;height:40px} b{position:absolute;right:0;width:8px;height:8px}";
  const { layer } = await drawn(css, '<div class="it"><b></b></div>', [{ name: "body", kind: "slot", prop: "Body", layers: [{ name: "mark", kind: "frame", at: "b" }] }]);
  const [mark] = layer("body").layers!;
  expect([stands(mark), mark.note]).toEqual([{ place: undefined }, expect.stringMatching(/place of its own.*drawn in the row/)]);
});

test("the page is as it was once a place is measured", async () => {
  const css = ".it{position:relative;display:flex;padding:8px} b{position:absolute;right:0;width:8px;height:8px}";
  const p = await show(css, '<div class="it" style="color: red;"><b></b></div>');
  const map = { key: "it", name: "It", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "it", kind: "frame", layers: [{ name: "mark", kind: "frame", at: "b" }] } } as PartMap;
  const before = await p.evaluate(() => document.body.innerHTML);
  await layersOf({ page: p, map, look: { Theme: "Light" }, variables, styles: new Map(), parts: [] });
  expect(await p.evaluate(() => document.body.innerHTML)).toBe(before);
});

test("rings lie under what a part holds, and the keyboard's over it, each with a name of its own", async () => {
  const css = ".it{border:1px solid var(--ink);outline:2px solid var(--red);outline-offset:1px;box-shadow:0 0 0 2px var(--paper), 0 0 0 4px var(--red)}";
  const { tree, layer } = await drawn(css, '<div class="it"><b></b></div>', [{ name: "ring", kind: "frame", at: "b" }]);
  expect(tree.layers!.map((l) => l.name)).toEqual(["ring-2", "ring-3", "ring", "focus-ring"]);
  expect(layer("ring-2")).toMatchObject({ kind: "frame", place: "outside", strokes: [{ tie: "Colour light/red" }], fields: { strokeWeight: { value: 2 }, insetX: { value: 2, plain: expect.stringMatching(/can't tie a layer's place/) }, insetY: { value: 2 } } });
  expect(layer("ring-3")).toMatchObject({ strokes: [{ tie: "Colour light/paper" }], fields: { strokeWeight: { value: 2 }, insetX: { value: 0 } } });
  expect(tree.note).toBeUndefined();
});

test("a ring that Figma cuts off, or that a slot can't hold, is said", async () => {
  const ring = "box-shadow:0 0 0 1px var(--red), 0 0 0 3px var(--ink)";
  const cut = await drawn(`.it{overflow:hidden;${ring}}`, '<div class="it"></div>', []);
  expect(cut.tree.note).toMatch(/^Its ring lies outside it, and Figma hides that/);
  // What a browser cuts off in a field is only its own words: its ring is whole.
  const { tree: field } = await drawn(`.it{border:0;${ring}}`, '<input class="it">', []);
  expect([field.fields.overflow, field.note]).toEqual([undefined, undefined]);
  // Its own line isn't cut, and neither is a ring inside it.
  expect((await drawn(".it{overflow:hidden;box-shadow:0 0 0 1px var(--red), inset 0 0 0 1px var(--ink)}", '<div class="it"></div>', [])).tree.note).toBeUndefined();
  const { layer } = await drawn(`b{display:block;${ring}}`, '<div class="it"><b></b></div>', [{ name: "body", kind: "slot", at: "b", prop: "Body" }]);
  expect([layer("body").strokes!.map((s) => s.tie), layer("body").layers, layer("body").note]).toEqual([["Colour light/red"], undefined, expect.stringMatching(/ring.*slot/)]);
});

test("a part in a line of text has its ring where the browser draws it, and not round the line", async () => {
  const css = ".it{line-height:30px;padding:3px 0;box-shadow:0 0 0 2px var(--red)}";
  const html = '<p><a class="it">Words</a></p>';
  const { tree } = await drawn(css, html, []);
  // In Figma it is as tall as its line, 30, and its padding, 6.
  const { height } = (await (await show(css, html)).locator(".it").boundingBox())!;
  expect(height).toBeLessThan(30);
  expect(tree.layers).toMatchObject([{ name: "ring", fields: { insetX: { value: 0 }, insetY: { value: (height - 36) / 2 } } }]);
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

test("words that are partly seen through are so in Figma, once: a box's own words are, with the box", async () => {
  const css = `${font()} .it{font:16px/24px "Fern Sans"} .it p{margin:0;opacity:0.6}`;
  const { layer } = await drawn(css, '<div class="it"><p>Quiet</p></div>', [{ name: "quiet", kind: "text", at: "> p", style: "Body" }]);
  expect(layer("quiet").fields.opacity).toEqual({ value: 0.6, plain: "opacity: 0.6" });
  const own = await drawn(`${css} .it{opacity:0.5}`, '<div class="it">Off</div>', [{ name: "words", kind: "text", style: "Body" }]);
  expect([own.tree.fields.opacity?.value, own.layer("words").fields.opacity]).toEqual([0.5, undefined]);
});

test("what is seen through because of an element the map leaves out is said", async () => {
  const { layer } = await drawn(".it p{margin:0} .it i{display:block;opacity:0.4}", '<div class="it"><i><p><b>One</b></p></i></div>', [{ name: "one", kind: "frame", at: "> i > p" }]);
  expect(layer("one").note).toContain("What is round it is partly seen through (opacity: 0.4), which isn't drawn. Give that element a layer.");
});

test("words on several lines end where the browser ends them, and italics are said", async () => {
  const words = async (css: string) => tiesOf(await show(css, '<div class="it">Several words here</div>'), ".it", "text", variables, "Light");
  expect((await words(".it{font-style:italic}")).notes.join()).toMatch(/italic/);
  const lines = await words(".it{width:80px;padding:0 10px;text-align:center}");
  expect(lines.fields).toMatchObject({ width: { value: 60, plain: "where its lines end" }, textAlignHorizontal: { value: "CENTER" } });
  const one = await words("");
  expect([one.notes, one.fields.width]).toEqual([[], undefined]);
});

test("a part is one element: a layer only another like it holds isn't in its story", async () => {
  const p = await show("b{width:8px;height:8px}", '<div class="it"></div><div class="it"><b></b></div>');
  expect(await lostIn(p, ".it", { name: "it", kind: "frame", layers: [{ name: "mark", kind: "frame", at: "> b" }] })).toEqual(["mark isn't in its story: there is no .it > b."]);
});

test("a part found by either of two names has its layers looked for in the one element that is there", async () => {
  const root = ".it, .that";
  const page = await show(".it{display:inline-flex;padding:4px} b{width:8px;height:8px}", '<div class="it"><b></b></div>');
  const map = { key: "it", name: "It", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root, props: [], tree: { name: "it", kind: "frame", layers: [{ name: "mark", kind: "frame", at: "> b" }] } } as PartMap;
  const { layers } = await layersOf({ page, map, look: { Theme: "Light" }, variables, styles: new Map(), parts: [] });
  expect(layers).toMatchObject([{ name: "mark", fields: { width: { value: 8 } } }]);
});

test("a box that holds something is as large as its place makes it, and not as what it holds", async () => {
  const held = (at: string): MapLayer => ({ name: at, kind: "frame", at, layers: [{ name: "words", kind: "text", at, style: "Small" }] });
  const sized = async (css: string) => {
    const { layer } = await drawn(`${font()} .it{width:200px;font:700 10px/12px "Fern Sans"} b,i{font:inherit} ${css}`, '<div class="it"><b>One</b><i>Three</i></div>', [held("b"), held("i")]);
    return ["b", "i"].map((n) => values(layer(n).fields, "layoutSizingHorizontal", "width", "height"));
  };
  // Tabs that share their row alike go on sharing it in Figma, whatever its width.
  expect(await sized(".it{display:flex} b,i{flex:1}")).toEqual([["FILL", undefined, undefined], ["FILL", undefined, undefined]]);
  expect(await sized(".it{display:grid;grid-template-columns:1fr 3fr}")).toEqual([[undefined, 50, undefined], [undefined, 150, undefined]]);
  expect(await sized(".it{display:flex;height:40px} b{flex:0 0 32px}")).toEqual([[undefined, 32, 40], [undefined, undefined, 40]]);
});

test("words cut short have the room their block has, so that Figma cuts them where the browser does", async () => {
  const title = async (css: string, words = "Words that are cut short") => {
    const { layer } = await drawn(`${font()} .it{width:100px;gap:4px;font:700 10px/12px "Fern Sans"} b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis} i{width:16px;height:12px;flex:none} ${css}`, `<div class="it"><b>${words}</b><i></i></div>`, [{ name: "title", kind: "text", at: "b", style: "Small" }, { name: "icon", kind: "frame", at: "i" }]);
    return values(layer("title").fields, "textTruncation", "layoutSizingHorizontal", "width");
  };
  expect(await title(".it{display:flex} b{flex:1}")).toEqual(["ENDING", "FILL", undefined]);
  expect(await title(".it{display:flex;justify-content:space-between}")).toEqual(["ENDING", "FILL", undefined]);
  // A box as wide as what it holds has no width to give them, so they have their own.
  expect(await title(".it{display:inline-flex;width:auto;max-width:100px}")).toEqual(["ENDING", undefined, 80]);
  // Words that aren't cut are as wide as they are: in a copy they may be longer.
  expect(await title(".it{display:inline-flex;width:auto;max-width:100px}", "One")).toEqual(["ENDING", undefined, undefined]);
});

test("words are cut short by the block they stand in, whichever element has them", async () => {
  const cut = async (css: string, html: string, at?: string) => {
    const { fields } = (await drawn(`${font()} .it{width:100px;font:700 10px/12px "Fern Sans"} .cut{overflow:hidden;white-space:nowrap;text-overflow:ellipsis} i{width:16px;height:12px;flex:none} ${css}`, html, [{ name: "title", kind: "text", at, style: "Small" }, ...(html.includes("<i>") ? [{ name: "icon", kind: "frame" as const, at: "i" }] : [])])).layer("title");
    return values(fields, "textTruncation", "maxLines", "layoutSizingHorizontal", "width");
  };
  const words = "Words that are cut short";
  expect(await cut(".it{display:flex;gap:4px}", `<div class="it"><b class="cut"><u>${words}</u></b><i></i></div>`, "u")).toEqual(["ENDING", undefined, "FILL", undefined]);
  expect(await cut("", `<div class="it cut"><u>${words}</u></div>`, "u")).toEqual(["ENDING", undefined, "FILL", undefined]);
  expect(await cut("", `<div class="it cut">${words}</div>`)).toEqual(["ENDING", undefined, "FILL", undefined]);
  expect(await cut("b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}", `<div class="it"><b><u>${words}, and once more after that</u></b></div>`, "u")).toEqual(["ENDING", 2, "FILL", undefined]);
  // A box round that block that cuts what runs over its edge isn't theirs.
  expect(await cut("", `<div class="it cut"><p><u>${words}</u></p></div>`, "u")).toEqual([undefined, undefined, undefined, undefined]);
});

test("what the code hides is hidden in Figma: words nobody sees keep their room, and what isn't drawn takes none", async () => {
  const hidden = async (css: string) => {
    const { layer } = await drawn(`${font()} .it{display:flex;font:700 10px/12px "Fern Sans"} i{width:8px;height:8px} b,i{${css}}`, '<div class="it"><b>Save</b><i></i></div>', [{ name: "label", kind: "text", at: "b", style: "Small" }, { name: "mark", kind: "frame", at: "i" }]);
    return ["label", "mark"].map((n) => [layer(n).fields.opacity?.value, (layer(n) as { hidden?: boolean }).hidden]);
  };
  expect(await hidden("")).toEqual([[undefined, undefined], [undefined, undefined]]);
  expect(await hidden("opacity:0")).toEqual([[0, undefined], [0, undefined]]);
  expect(await hidden("visibility:hidden")).toEqual([[0, undefined], [0, undefined]]);
  expect(await hidden("display:none")).toEqual([[undefined, true], [undefined, true]]);
});

test("what ::before and ::after draw is said, and one that draws nothing isn't", async () => {
  const notes = async (css: string) => (await box(`.it{position:relative;display:flex} ${css}`, two)).notes;
  expect(await notes('.it::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--red)}')).toEqual([expect.stringMatching(/::after/)]);
  expect(await notes('.it::before{content:"";width:8px;height:8px;border:1px solid var(--red)}')).toEqual([expect.stringMatching(/::before/)]);
  expect(await notes('.it::after{content:" *";color:var(--red)}')).toEqual([expect.stringMatching(/::after/)]);
  // What keeps floats in, and what makes a small button easier to press.
  expect(await notes('.it::before,.it::after{content:"";display:table}')).toEqual([]);
  expect(await notes('.it::after{content:"";position:absolute;inset:-8px}')).toEqual([]);
});

test("words keep the opacity and the width of their own element, and what else it draws is said", async () => {
  const label = async (css: string) => (await drawn(`${font()} .it{display:flex;font:10px/12px "Fern Sans"} b{font-weight:400;${css}}`, '<div class="it"><b>One</b><i>Two</i></div>', [{ name: "label", kind: "text", at: "b", style: "Small" }])).layer("label");
  expect((await label("opacity:.6")).fields.opacity).toEqual({ value: 0.6, plain: "opacity: .6" });
  expect((await label("width:90px")).fields.width).toEqual({ value: 90, plain: "width: 90px" });
  for (const css of ["background:var(--red)", "padding:4px 8px", "border:1px solid var(--red)", "rotate:4deg"]) expect((await label(css)).note, css).toMatch(/frame/);
  expect((await label("")).note).toBeUndefined();
});

test("what an auto margin pushes to the end or to the middle stands there in Figma, or it is said", async () => {
  const pushed = await box(".it{display:flex;width:200px} p+p{margin-left:auto}", two);
  expect([values(pushed.fields, "primaryAxisAlignItems"), pushed.notes]).toEqual([["SPACE_BETWEEN"], []]);
  const middle = await box(".it{display:flex;width:90px;height:40px} b{margin:auto;width:8px;height:8px}", '<div class="it"><b></b></div>');
  expect([values(middle.fields, "primaryAxisAlignItems", "counterAxisAlignItems"), middle.notes]).toEqual([["CENTER", "CENTER"], []]);
  // Figma can't push one of three.
  const last = await box(".it{display:flex;width:200px} i{width:8px;height:8px} .last{margin-left:auto}", '<div class="it"><i></i><i></i><i class="last"></i></div>');
  expect(last.notes).toEqual([expect.stringMatching(/margin.*auto/)]);
});

test("a picture, and a control that the browser draws itself, are said", async () => {
  const notes = async (html: string, css = "") => (await box(`.it{width:20px;height:20px} ${css}`, html)).notes;
  expect(await notes('<img class="it" alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">')).toEqual([expect.stringMatching(/picture/)]);
  for (const control of ['<input class="it" type="checkbox">', '<input class="it" type="range">', '<progress class="it" value="0.4"></progress>']) expect(await notes(control), control).toEqual([expect.stringMatching(/browser draws/)]);
  // One the CSS draws is a box like any other.
  expect(await notes('<input class="it" type="checkbox">', ".it{appearance:none;border:1px solid var(--ink)}")).toEqual([]);
});

test("what CSS does to a drawing as a whole, and Figma isn't told of, is said", async () => {
  const notes = async (css: string) => (await tiesOf(await show(`.it{${css}}`, '<svg class="it" width="8" height="8" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>'), ".it", "shape", variables, "Light")).notes;
  for (const css of ["filter:invert(1)", "mask-image:linear-gradient(#000,transparent)", "clip-path:circle(2px)", "mix-blend-mode:multiply", "zoom:2"]) expect(await notes(css), css).toEqual([`What ${css.split(":")[0]} does to it isn't drawn.`]);
  expect(await notes("")).toEqual([]);
});

test("the words of a field are its value, or what stands there until it has one, in the middle of it", async () => {
  const field = async (html: string) => {
    const { tree, layer } = await drawn(`${font()} .it{width:120px;height:36px;padding:0 8px;border:0;font:700 10px/12px "Fern Sans";color:var(--ink)} .it::placeholder{color:var(--red)}`, html, [{ name: "value", kind: "text", style: "Small" }]);
    return [layer("value").words, layer("value").fills![0].tie, tree.fields.counterAxisAlignItems?.value];
  };
  expect(await field('<input class="it" value="Ada">')).toEqual(["Ada", "Colour light/ink", "CENTER"]);
  expect(await field('<input class="it" placeholder="Your name">')).toEqual(["Your name", "Colour light/red", "CENTER"]);
  expect(await field('<select class="it"><option>Fern</option><option>Moss</option></select>')).toEqual(["Fern", "Colour light/ink", "CENTER"]);
  // Nobody sees the letters of a password.
  expect(await field('<input class="it" type="password" value="fern">')).toEqual(["••••", "Colour light/ink", "CENTER"]);
  expect(await field('<input class="it" type="password" placeholder="At least 8 letters">')).toEqual(["At least 8 letters", "Colour light/red", "CENTER"]);
});

test("a line break in words is one in Figma, and words in an element among them are said to be left out", async () => {
  const words = async (html: string) => (await drawn(`${font()} .it{font:10px/12px "Fern Sans"} .heard{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`, `<p class="it">${html}</p>`, [{ name: "words", kind: "text", style: "Small" }])).layer("words");
  expect((await words("One<br>Two")).words).toBe("One\nTwo");
  expect((await words("Saved <b>3 files</b>.")).note).toMatch(/3 files/);
  // Only heard, they aren't drawn anyway.
  expect((await words('Docs<span class="heard"> (opens in a new tab)</span>')).note).toBeUndefined();
});

test("what a stylesheet says of a drawing's pieces and groups is written on them", async () => {
  const path = async (css: string, inner: string) => (await tiesOf(await show(css, `<svg class="it" width="24" height="24" viewBox="0 0 24 24">${inner}</svg>`), ".it", "shape", variables, "Light")).path!;
  expect(await path(".arc{fill:none;stroke:var(--red);stroke-dasharray:40px 20px;stroke-dashoffset:5px}", '<circle class="arc" cx="12" cy="12" r="9"/>')).toMatch(/<circle(?=[^>]* stroke-dasharray="40, 20")(?=[^>]* stroke-dashoffset="5")/);
  expect(await path(".it{fill-rule:evenodd}", '<path d="M0 0h24v24H0zM8 8h8v8H8z"/>')).toMatch(/<path[^>]* fill-rule="evenodd"/);
  expect(await path(".back{opacity:.4}", '<g class="back"><path d="M0 0h9v9z"/></g><path d="M9 9h9v9z"/>')).toMatch(/<g[^>]* opacity="0.4"/);
  expect(await path(".moon{display:none}", '<g><path d="M0 0h9v9z"/></g><g class="moon"><path d="M9 9h9v9z"/></g>')).not.toContain("M9 9");
});

test("what cuts a drawing isn't painted like the rest of it", async () => {
  const cut = async (inside: string) => (await tiesOf(await show(".white{fill:#fff;stroke:none}", `<svg class="it" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">${inside}</svg>`), ".it", "shape", variables, "Light")).path!;
  // A line inside a shape, as Figma itself writes one: the mask is white and has no line.
  expect(await cut('<mask id="m"><path class="white" d="M2 2h20v20H2z"/></mask><path mask="url(#m)" d="M2 2h20v20H2z"/>')).toMatch(/<mask[^>]*><path(?=[^>]* fill="rgb\(255, 255, 255\)")(?=[^>]* stroke="none")/);
  // Of a clip path only the shape counts.
  expect(await cut('<clipPath id="c"><path d="M0 0h24v24H0z"/></clipPath><path clip-path="url(#c)" d="M4 4h9v9z"/>')).toMatch(/<clipPath[^>]*><path(?=[^>]* fill="#fff")(?=[^>]* stroke="none")/);
});

test("a mask in a drawing keeps its own colours, which say what it shows", async () => {
  const p = await show(".it{color:var(--red)}", '<svg class="it" width="24" height="24" viewBox="0 0 24 24" fill="none"><mask id="m" style="mask-type:alpha"><path fill="#fff" d="M0 0h24v24H0z"/></mask><g mask="url(#m)"><path fill="currentColor" d="M4 4h16v16H4z"/></g></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect(m.fills.map((f) => f.tie)).toEqual(["Colour light/red"]);
  expect(m.path).toMatch(/<mask [^>]*mask-type: ?alpha[^>]*><path(?=[^>]* fill="rgb\(255, 255, 255\)")(?=[^>]* stroke="none")/);
  expect(m.path).toContain('<path d="M4 4h16v16H4z">');
});

test("a drawing's colours are written as Figma reads them, a gradient's in it too", async () => {
  const drawing = async (inner: string) => tiesOf(await show("", `<svg class="it" width="24" height="24" viewBox="0 0 24 24">${inner}</svg>`), ".it", "shape", variables, "Light");
  const two = await drawing('<path fill="oklch(1 0 0 / .5)" d="M0 0h9v9z"/><path stroke="color-mix(in srgb, white, black)" fill="none" d="M9 9h9v9z"/>');
  expect(two.path).toMatch(/fill="rgba\(255, 255, 255, 0\.5\)".*stroke="rgb\(12[78], 12[78], 12[78]\)"/);
  const blend = await drawing('<defs><linearGradient id="g"><stop style="stop-color:var(--red)"/><stop offset="1" stop-color="var(--ink)" stop-opacity="var(--none, .5)"/></linearGradient></defs><path fill="url(#g)" d="M0 0h9v9z"/>');
  expect(blend.path).toMatch(/<stop [^>]*stop-color="rgb\(204, 0, 0\)".*<stop [^>]*stop-color="rgb\(17, 17, 17\)"[^>]* stop-opacity="0\.5"/);
  for (const { path } of [two, blend]) expect(path).not.toMatch(/oklch|color\(|var\(/);
});

test("a dashed line in a drawing is said: Figma cuts it elsewhere", async () => {
  const notes = async (more: string) => (await tiesOf(await show("", `<svg class="it" width="24" height="24" viewBox="0 0 24 24"><circle fill="none" stroke="red" cx="12" cy="12" r="9" ${more}/></svg>`), ".it", "shape", variables, "Light")).notes;
  expect([await notes('stroke-dasharray="30 60"'), await notes("")]).toEqual([[expect.stringMatching(/dash/)], []]);
});

test("one that stands otherwise than the rest of its row or column is said", async () => {
  for (const css of [".it{display:flex;align-items:center;height:60px} p+p{align-self:flex-start}", ".it{display:flex;flex-direction:column} p+p{align-self:flex-end}", ".it{display:grid;width:200px} p+p{justify-self:end}"]) {
    expect((await box(css, two)).notes, css).toEqual([expect.stringMatching(/stands otherwise than the rest/)]);
  }
  // As all do, or where the line of the rest is, it is none.
  for (const css of [".it{display:flex;height:60px} p{align-self:center}", ".it{display:flex;align-items:center;height:20px} p+p{align-self:flex-start}"]) expect((await box(css, two)).notes, css).toEqual([]);
});

test("a row that another order, or the page's direction, turns round is said, and keeps its gap", async () => {
  for (const [css, html] of [[".it{display:flex;gap:4px} p+p{order:-1}", two], [".it{display:flex;gap:4px}", two.replace('class="it"', 'class="it" dir="rtl"')]]) {
    const m = await box(css, html);
    expect([m.fields.itemSpacing.value, m.notes], css).toEqual([4, [expect.stringMatching(/turned round/)]]);
  }
});

test("the space between an icon and the words of a button is the gap between them", async () => {
  const [css, html] = [".it{border:0;padding:0 8px;font:16px/20px monospace} i{display:inline-block;width:16px;height:16px}", '<button class="it"><i></i> Save</button>'];
  const p = await show(css, html);
  const space = await p.evaluate(() => {
    const range = document.createRange();
    range.setStart(document.querySelector(".it")!.lastChild!, 0);
    range.setEnd(document.querySelector(".it")!.lastChild!, 1);
    return range.getBoundingClientRect().width;
  });
  expect(space).toBeGreaterThan(5);
  expect((await tiesOf(p, ".it", "frame", variables, "Light")).fields.itemSpacing?.value).toBeCloseTo(space, 1);
  // So it isn't one of the words too.
  const { layer } = await drawn(`${font()} ${css} .it{font-family:"Fern Sans"}`, html, [{ name: "icon", kind: "frame", at: "i" }, { name: "words", kind: "text", style: "Small" }]);
  expect(layer("words").words).toBe("Save");
});

test("words with a link or a bold word among them are one line of words, not things in a row", async () => {
  const said = async (html: string, layers: MapLayer[] = [{ name: "words", kind: "text", style: "Small" }]) => {
    const { tree, layer } = await drawn(`${font()} .it{width:200px;font:10px/12px "Fern Sans"} b,a{font-weight:400}`, `<p class="it">${html}</p>`, layers);
    return [layer("words").words, tree.fields.itemSpacing?.value, tree.note];
  };
  expect(await said("Saved <b>3 files</b>, see <a>them</a>.")).toEqual(["Saved 3 files, see them.", undefined, undefined]);
  expect(await said("One<br>Two")).toEqual(["One\nTwo", undefined, undefined]);
  // A link with a layer of its own is a thing beside them.
  expect(await said("Need help? <a>Write to us</a>", [{ name: "words", kind: "text", style: "Small" }, { name: "link", kind: "text", at: "a", style: "Small" }])).toEqual(["Need help?", 6, undefined]);
});

test("lines the code keeps are kept, and the room it is written with isn't", async () => {
  const words = async (css: string) => (await drawn(`${font()} .it{width:200px;font:10px/12px "Fern Sans";${css}}`, '<p class="it">  One   two\n      Three</p>', [{ name: "words", kind: "text", style: "Small" }])).layer("words").words;
  expect(await words("")).toBe("One two Three");
  expect(await words("white-space:pre-line")).toBe("One two\nThree");
  expect(await words("white-space:pre-wrap")).toBe("  One   two\n      Three");
});

test("what CSS does to words that Figma isn't told of is said", async () => {
  const notes = async (css: string, words = "One") => (await tiesOf(await show(`.it{width:60px;font:10px/12px "Fern Sans";${css}}`, `<p class="it">${words}</p>`), ".it", "text", variables, "Light")).notes;
  for (const css of ["font-variant:small-caps", "font-variant:tabular-nums", 'font-feature-settings:"ss01"', 'font-variation-settings:"wght" 650', "font-stretch:75%", "zoom:2", "word-spacing:8px", "text-indent:20px", "writing-mode:vertical-rl", "filter:blur(4px)", "mask-image:linear-gradient(#000,transparent)", "clip-path:circle(2px)", "mix-blend-mode:multiply", "-webkit-text-stroke-width:1px", "text-box-trim:trim-both"]) expect(await notes(css), css).toEqual([expect.stringMatching(css.split(":")[0])]);
  // Where lines break shows only in more than one.
  expect([await notes("text-wrap:balance"), await notes("text-wrap:balance", "Words on two lines")]).toEqual([[], [expect.stringMatching(/text-wrap/)]]);
  expect(await notes("", "Words on two lines")).toEqual([]);
});

test("a first letter, or a first line, that looks otherwise is said, of the words that start with it", async () => {
  const notes = async (css: string, html = '<p class="it">One</p>') => (await tiesOf(await show(`p{margin:0;font:10px/12px "Fern Sans"} ${css}`, html), ".it", "text", variables, "Light")).notes;
  for (const css of ["font-size:20px", "color:red", "font-weight:700", "float:left"]) expect(await notes(`p::first-letter{${css}}`), css).toEqual(["Its first letter looks otherwise (::first-letter), which isn't drawn."]);
  expect(await notes("p::first-line{color:red}")).toEqual(["Its first line looks otherwise (::first-line), which isn't drawn."]);
  expect(await notes("")).toEqual([]);
  // The words of a paragraph may be in an element of their own. Those further on have nothing of it.
  const large = "p::first-letter{font-size:20px}";
  expect([await notes(large, '<p><span class="it">One</span> two</p>'), await notes(large, '<p>One <span class="it">two</span></p>')]).toEqual([[expect.stringMatching(/first letter/)], []]);
});

test("a table's cells are as wide as the table makes them", async () => {
  const { layer } = await drawn("table{border-spacing:0;width:300px} td{padding:6px 8px} b{display:block;height:4px} .one b{width:40px} .two b{width:20px}", '<table><tr class="it"><td class="one"><b></b></td><td class="two"><b></b></td></tr></table>', ["one", "two"].map((name) => ({ name, kind: "frame", at: `.${name}`, layers: [{ name: "mark", kind: "frame", at: `.${name} b` }] })));
  const [one, two] = ["one", "two"].map((name) => Number(layer(name).fields.width?.value));
  expect(one + two).toBeCloseTo(300, 0);
  expect(one).toBeGreaterThan(two + 20);
});

test("a row with nothing to spread is packed: something in it takes what is left", async () => {
  const main = async (css: string) => (await drawn(`.it{display:flex;justify-content:space-between;gap:8px;width:200px} b,i{width:20px;height:8px} ${css}`, '<div class="it"><b></b><i></i></div>', [{ name: "b", kind: "frame", at: "b" }, { name: "i", kind: "frame", at: "i" }])).tree.fields.primaryAxisAlignItems.value;
  expect([await main(""), await main("b{flex:1}")]).toEqual(["SPACE_BETWEEN", "MIN"]);
  // Or it is as long as what it holds.
  const inner = await drawn(".it{display:flex} u{display:flex;justify-content:space-between;gap:8px} b,i{width:20px;height:8px}", '<div class="it"><u><b></b><i></i></u></div>', [{ name: "row", kind: "frame", at: "u", layers: [{ name: "b", kind: "frame", at: "b" }, { name: "i", kind: "frame", at: "i" }] }]);
  expect(values(inner.layer("row").fields, "primaryAxisAlignItems", "itemSpacing", "width")).toEqual(["MIN", 8, undefined]);
});

test("a layer said to fill what is as wide as what it holds keeps its own size, and that is said", async () => {
  const two = async (css: string) => (await drawn(`.it{display:inline-flex} b,i{width:20px;height:8px} ${css}`, '<div class="it"><b></b><i></i></div>', [{ name: "b", kind: "frame", at: "b", fill: true }, { name: "i", kind: "frame", at: "i" }])).layer("b");
  const [free, wide] = [await two(""), await two(".it{width:90px}")];
  expect([values(free.fields, "layoutSizingHorizontal", "width"), free.note]).toEqual([[undefined, 20], expect.stringMatching(/nothing left to fill/)]);
  expect([values(wide.fields, "layoutSizingHorizontal"), wide.note]).toEqual([["FILL"], undefined]);
  // A slot that takes its row's layout fills it both ways, and down only one that has a height.
  const slot = async (css: string) => values((await drawn(`.it{width:90px;${css}}`, '<div class="it"></div>', [{ name: "Body", kind: "slot", prop: "Body", fill: true }])).layer("Body").fields, "layoutSizingHorizontal", "layoutSizingVertical");
  expect([await slot(""), await slot("height:60px")]).toEqual([["FILL", undefined], ["FILL", "FILL"]]);
});

test("only an <svg> can be a drawing: where the map names another element, the one in it is asked for", async () => {
  const stops = (html: string) => drawn("b,i{display:block;width:8px;height:8px}", `<div class="it">${html}</div>`, [{ name: "mark", kind: "shape", at: "b" }]).then(() => "drawn", (e: Error) => e.message);
  expect(await stops('<b><svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg></b>')).toMatch(/^mark is a drawing.*<b>.*at the <svg> in it/);
  expect(await stops("<b></b>")).toMatch(/^mark is a drawing.*map it as a frame/);
});

for (const [css, says] of [
  ["mask-image:linear-gradient(#000,transparent)", /mask/],
  ["clip-path:circle(40%)", /clip-path/],
  ["filter:brightness(.5)", /filter/],
  ["background-clip:content-box;padding:4px", /background-clip/],
  ["zoom:2", /zoom/],
  ["border:4px solid transparent;border-image:linear-gradient(red,blue) 1", /border-image/],
  ["text-shadow:1px 1px 0 red", /text-shadow/],
] as const) {
  test(`${css.split(":")[0]} is said: Figma isn't told of it`, async () => {
    expect((await box(`.it{background:var(--red);${css}}`, two)).notes).toEqual([expect.stringMatching(says)]);
  });
}

test("a size is the one the browser draws, where the CSS says another", async () => {
  const at = async (css: string) => {
    const { layer } = await drawn(`.it{width:200px} b,i{display:block;height:8px} ${css}`, '<div class="it"><b></b><i></i></div>', [{ name: "b", kind: "frame", at: "b" }, { name: "i", kind: "frame", at: "i" }]);
    return values(layer("b").fields, "layoutSizingHorizontal", "width", "height");
  };
  // A rule: nothing high, and a line.
  expect(await at("b{height:0;border-top:1px solid var(--ink)}")).toEqual(["FILL", undefined, 1]);
  // Two that are given more than there is.
  expect(await at(".it{display:flex} b,i{width:150px}")).toEqual([undefined, 100, 8]);
  // It grows with its box, and is narrower than it.
  expect(await at("b{width:calc(100% - 40px)}")).toEqual([undefined, 160, 8]);
});

test("an element that has no box of its own isn't measured as one, and that is said", async () => {
  const { layer } = await drawn("body{padding:20px} .it{display:flex;gap:4px} u{display:contents} b,i{width:8px;height:8px}", '<div class="it"><u><b></b><i></i></u></div>', [{ name: "both", kind: "frame", at: "u", layers: [{ name: "b", kind: "frame", at: "b" }, { name: "i", kind: "frame", at: "i" }] }]);
  expect(values(layer("both").fields, "paddingLeft", "paddingTop")).toEqual([undefined, undefined]);
  expect(layer("both").note).toMatch(/display: contents/);
});

test("an element the map has no frame for, and that has room or a row of its own, is said", async () => {
  const note = async (css: string) => (await drawn(`b{display:block;width:8px;height:8px} ${css}`, '<div class="it"><div class="body"><b></b></div></div>', [{ name: "mark", kind: "frame", at: ".body b" }])).tree.note;
  expect(await note(".body{padding:12px}")).toBe("Its map has no frame for <div body>, which has room, paint or a layout of its own: that isn't drawn.");
  expect(await note(".body{background:var(--red)}")).toMatch(/no frame for <div body>/);
  expect(await note("")).toBeUndefined();
});

/** What is said of a part whose map leaves its wrapper out: the layers are found in it by their classes. */
const wrapped = async (css: string, inside: string, layers = [".a", ".b"], html = `<div class="it"><div class="in">${inside}</div></div>`) =>
  (await drawn(`p,i{display:block} i{width:16px;height:16px} ${font()} .it{font:10px/12px "Fern Sans"} ${css}`, html, layers.map((at): MapLayer => (at === ".w" ? { name: "words", kind: "text", at, style: "Small" } : { name: at.slice(1), kind: "frame", at })))).tree.note;
const NO_FRAME = /^Its map has no frame for <[a-z]+ in>, which has room, paint or a layout of its own: that isn't drawn\.$/;

test("a wrapper left out of the map is said when it holds more than one thing, however they stand in it", async () => {
  const [a, b] = ['<i class="a"></i>', '<i class="b"></i>'];
  expect(await wrapped("", a + b)).toMatch(NO_FRAME);
  expect(await wrapped(".in{display:flex}", a + b)).toMatch(NO_FRAME);
  expect(await wrapped("i{display:inline-block}", a + b)).toMatch(NO_FRAME);
  expect(await wrapped("", `Words ${a}`, [".a"])).toMatch(/no frame for <div in>.* leaves out "Words"/);
  // One that has no box is no wrapper, and what takes no room in it, or is out of its row, is no other thing.
  expect(await wrapped(".it{display:flex} .in{display:contents}", a + b)).toBeUndefined();
  expect(await wrapped(".off{position:absolute;width:1px;height:1px;overflow:hidden}", `${a}<b></b><span class="off">Close</span>`, [".a"])).toBeUndefined();
});

test("a wrapper left out of the map is said when it makes other room than what it holds", async () => {
  const beside = (css: string, inside = '<i class="a"></i>') => wrapped(css, "", [".a", ".b"], `<div class="it"><div class="in">${inside}</div><i class="b"></i></div>`);
  expect(await beside(".it{display:flex} .in{width:32px}")).toMatch(NO_FRAME);
  expect(await beside(".it{display:flex;width:200px} .in{flex:1}")).toMatch(NO_FRAME);
  expect(await beside(".it{display:flex} .a{margin-right:4px}")).toMatch(NO_FRAME);
  expect(await beside(".in{min-height:40px}")).toMatch(NO_FRAME);
  expect(await wrapped(".in{min-height:40px}", '<i class="a"></i>', [".a"])).toMatch(NO_FRAME);
  expect(await wrapped(".it{width:200px} .in{text-align:center} .a{display:inline-block}", '<i class="a"></i>', [".a"])).toMatch(NO_FRAME);
  expect(await wrapped(".in{width:8px;overflow:hidden}", '<i class="a"></i>', [".a"])).toMatch(NO_FRAME);
  // As large as that, or where nothing goes by it, it has none of its own; its margins are the row's.
  expect(await beside(".it{display:flex}")).toBeUndefined();
  expect(await beside(".it{display:flex;align-items:center;height:40px} .in{display:flex;align-items:center;height:24px}")).toBeUndefined();
  expect(await beside(".it{display:flex;gap:4px} .in{margin-right:8px}")).toBeUndefined();
  expect(await beside(".it{width:200px}")).toBeUndefined();
  expect(await wrapped(".it{position:relative;width:80px;height:40px} .in{position:absolute;right:0;width:32px;height:32px}", '<i class="a"></i>', [".a"])).toBeUndefined();
  // Words that take their row, stand in the middle of it, or are cut short after some lines, are drawn so.
  expect(await wrapped(".it{width:60px} .in{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}", '<span class="w">Saved, and saved again, and once more</span>', [".w"])).toBeUndefined();
  expect(await wrapped(".it{line-height:normal}", '<span class="w">Saved</span>', [".w"])).toBeUndefined();
  for (const align of ["left", "center", "right"]) expect(await wrapped(`.it{width:200px} .in{text-align:${align}}`, '<span class="w">Saved</span>', [".w"]), align).toBeUndefined();
});

test("words in an element of an inline part, or of an inline box, are as wide as they are", async () => {
  const words = async (css: string, html: string, layers: MapLayer[] = [{ name: "words", kind: "text", at: ".w", style: "Small" }]) => {
    const { tree, layer } = await drawn(`${font()} .it{font:10px/12px "Fern Sans"} ${css}`, html, layers);
    const { fields } = layer("words") ?? layer("box").layers![0];
    return [tree.fields.width?.value, fields.width?.value, fields.layoutSizingHorizontal?.value];
  };
  expect(await words("", '<a class="it" href="#"><span class="w">Docs</span></a>')).toEqual([undefined, undefined, undefined]);
  expect(await words(".it{padding:2px 8px;background:var(--red)}", '<span class="it"><span class="w">New</span></span>')).toEqual([undefined, undefined, undefined]);
  expect(await words(".it{width:200px} .n{padding:0 4px;background:var(--red)}", '<div class="it"><span class="n"><span class="w">New</span></span></div>', [{ name: "box", kind: "frame", at: ".n", layers: [{ name: "words", kind: "text", at: ".w", style: "Small" }] }])).toEqual([200, undefined, undefined]);
});

test("what a wrapper left out of the map does to the look of what it holds is said of that", async () => {
  const note = async (css: string) => (await drawn(`b{display:block;width:8px;height:8px} ${css}`, '<div class="it"><div class="in"><b></b></div></div>', [{ name: "mark", kind: "frame", at: "b" }])).layer("mark").note;
  expect(await note(".in{transform:rotate(180deg)}")).toBe("What is round it changes how it looks (transform), which isn't drawn.");
  for (const [css, by] of [["scale:.5", "scale"], ["rotate:45deg", "rotate"], ["filter:invert(1)", "filter"], ["clip-path:circle(2px)", "clip-path"], ["mask-image:linear-gradient(#000,transparent)", "mask-image"], ["mix-blend-mode:multiply", "mix-blend-mode"], ["zoom:2", "zoom"]]) expect(await note(`.in{${css}}`), css).toContain(`(${by})`);
  // Only moved, it looks as it did.
  expect(await note(".in{transform:translateX(4px)}")).not.toMatch(/changes how it looks/);
  expect(await note("")).toBeUndefined();
});

test("what shows in a part and no layer draws is said: words, a field's too, drawings and pictures", async () => {
  const note = async (html: string, layers: MapLayer[] = []) => (await drawn(`${font()} .it{font:10px/12px "Fern Sans"} p{margin:0} .off{position:absolute;width:1px;height:1px;overflow:hidden} svg{display:block;width:8px;height:8px}`, html, layers)).tree.note;
  const one: MapLayer = { name: "one", kind: "text", at: ".one", style: "Small" };
  expect(await note('<div class="it">Saved</div>')).toBe('Its map leaves out "Saved": no layer draws that.');
  expect(await note('<div class="it"><p class="one">One</p><p>Two <b>three</b></p><svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg></div>', [one])).toBe('Its map leaves out "Two three" and an <svg>: no layer draws that.');
  expect(await note('<input class="it" value="ada">')).toMatch(/leaves out "ada"/);
  // Beside words that a layer has, too, and a box with nothing in it, that shows or only takes room.
  const own: MapLayer = { name: "own", kind: "text", style: "Small" };
  expect(await note('<div class="it" style="display:flex"><svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>Save</div>', [own])).toBe("Its map leaves out an <svg>: no layer draws that.");
  expect(await note('<div class="it" style="display:flex"><i class="dot on" style="width:8px;height:8px;background:var(--red)"></i>Live</div>', [own])).toBe("Its map leaves out <i dot on>: no layer draws that.");
  expect(await note('<div class="it"><p class="one">One</p><hr></div>', [one])).toMatch(/leaves out <hr>:/);
  expect(await note('<div class="it"><p class="one">One</p><u style="position:absolute;width:9px;height:2px;border-top:1px solid"></u></div>', [one])).toMatch(/leaves out <u>:/);
  expect(await note('<style>.tick::after{content:"";display:block;width:4px;height:4px;background:var(--red)}</style><div class="it"><p class="one">One</p><u class="tick"></u></div>', [one])).toMatch(/leaves out <u tick>:/);
  expect(await note('<div class="it" style="display:flex;width:90px"><p class="one">One</p><u style="flex:1"></u></div>', [one])).toMatch(/leaves out <u>:/);
  for (const none of ["<u></u>", '<u style="display:none"></u>', '<u style="position:absolute;width:9px;height:9px"></u>', '<u style="display:block"></u>']) expect(await note(`<div class="it"><p class="one">One</p>${none}</div>`, [one]), none).toBeUndefined();
  // What nobody sees is none, nor what is in a copy, or in a slot: with a place of its own, or taking its row's.
  expect(await note('<div class="it"><p class="one">One</p><span class="off">Close</span><p style="visibility:hidden">Two</p></div>', [one])).toBeUndefined();
  for (const at of [".body", undefined]) expect(await note('<div class="it"><p class="one">One</p><div class="body"><p>Any</p></div></div>', [one, { name: "Content", kind: "slot", prop: "Content", at }]), at).toBeUndefined();
});

test("things under one another have no line of words to stand on: only a row in Figma has", async () => {
  expect(values((await box(".it{display:flex;align-items:baseline}", two)).fields, "layoutMode", "counterAxisAlignItems")).toEqual(["HORIZONTAL", "BASELINE"]);
  expect(values((await box(".it{display:flex;flex-direction:column;align-items:baseline}", two)).fields, "layoutMode", "counterAxisAlignItems")).toEqual(["VERTICAL", "MIN"]);
});
