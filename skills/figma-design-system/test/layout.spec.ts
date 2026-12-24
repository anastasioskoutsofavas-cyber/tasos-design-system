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
  expect(tree.note).toBeUndefined();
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
  expect([layer("line").fields.width, layer("line").fields.height]).toEqual([{ value: 1, plain: "width: 1px" }, { value: 40, plain: AS }]);
  expect([layer("holder").fields.width, layer("holder").fields.height]).toEqual([{ value: 18, plain: AS }, { value: 40, plain: AS }]);
  // Out of the row, it is as tall as its two sides leave it.
  const { width } = (await (await show(css, '<div class="it"><i></i><u><s></s></u><b></b></div>')).locator("b").boundingBox())!;
  expect([layer("half").fields.width, layer("half").fields.height, layer("half").fields.bottom.value]).toEqual([{ value: width, plain: AS }, undefined, 0]);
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
  const { tree: field } = await drawn(`.it{border:0;${ring}}`, '<input class="it" value="Words">', []);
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
