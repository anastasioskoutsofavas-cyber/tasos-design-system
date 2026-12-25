// The line under words: how thick it is where it is drawn, which element has it, and what Figma can't draw of it.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import type { TextStyle } from "../scripts/kit-format.mjs";
import { measure } from "../scripts/measure.mjs";
import { layersOf, type PartMap } from "../scripts/parts.mjs";
import { tiesOf } from "../scripts/ties.mjs";

let browser: Awaited<ReturnType<typeof openBrowser>>;
test.beforeAll(async () => void (browser = await openBrowser()));
test.afterAll(() => browser.close());

const show = (css: string, html = '<a class="it">Words</a>') =>
  browser.show(`data:text/html,${encodeURIComponent(`<!doctype html><style>:root{--thick:2px} body{font:14px/22px "Fern Sans";margin:20px;background:#fff} ${css}</style>${html}`)}`, { root: ".it", dark: "computer" });
const read = async (css: string, html?: string) => measure(await show(css, html), ".it", "text");
const line = async (css: string, html?: string) => {
  const { fields } = await read(css, html);
  return [fields.textDecoration?.value, fields.textDecorationThickness?.value, fields.textDecorationOffset?.value];
};

/** How thick the browser draws the red line under each `b`'s white words and how far below them, and what is read of both, by its id. */
async function both(css: string, rows: string[]) {
  const page = await show(`.row{position:relative;height:40px;overflow:hidden} b{font-weight:400} body{color:#fff;line-height:30px} ${css}`, `<div class="it">${rows.map((r) => `<div class="row">${r}</div>`).join("")}</div>`);
  const shot = `data:image/png;base64,${(await page.screenshot({ fullPage: true })).toString("base64")}`;
  const drawn = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: img.width, height: img.height });
    const all = canvas.getContext("2d")!;
    all.drawImage(img, 0, 0);
    return Object.fromEntries([...document.querySelectorAll("b")].map((b) => {
      const words = document.createRange();
      words.selectNodeContents(b);
      // A box of nothing stands where the words do.
      const foot = Object.assign(document.createElement("i"), { style: "display:inline-block;width:0;height:0" });
      const row = b.closest(".row")!.getBoundingClientRect();
      const { data } = all.getImageData((words.getBoundingClientRect().left + 12) * devicePixelRatio, row.top * devicePixelRatio, 1, row.height * devicePixelRatio);
      let red = 0;
      for (let i = 0; i < data.length; i += 4) red += (255 - data[i + 1]) / 255;
      const first = [...data].findIndex((v, i) => i % 4 === 1 && v < 128) >> 2;
      b.append(foot);
      const below = first / devicePixelRatio - (foot.getBoundingClientRect().bottom - row.top);
      foot.remove();
      return [b.id, { thick: Math.round((red / devicePixelRatio) * 100) / 100, below }];
    }));
  }, shot);
  const told: Record<string, unknown> = {};
  const away: Record<string, unknown> = {};
  for (const id of Object.keys(drawn)) {
    const { fields } = await measure(page, `[id="${id}"]`, "text");
    told[id] = fields.textDecoration ? fields.textDecorationThickness.value : 0;
    away[id] = fields.textDecorationOffset?.value;
  }
  const seen = (what: "thick" | "below") => Object.fromEntries(Object.entries(drawn).map(([id, d]) => [id, d[what]]));
  return { drawn: seen("thick"), told, below: seen("below"), away };
}

test("it is as thick as the browser draws it", async () => {
  const sizes = [12, 13, 14, 15, 16, 18, 20, 24];
  const { drawn, told } = await both("b{text-decoration:underline #f00}", sizes.flatMap((n) => ["auto", "1.5px", "2px", "3px"].map((t) => `<b id="${t} at ${n}" style="font-size:${n}px;text-decoration-thickness:${t}">nnnnnn</b>`)));
  expect(told).toEqual(drawn);
  expect(["auto at 12", "auto at 14", "auto at 16", "auto at 24"].map((id) => drawn[id])).toEqual([1, 1, 1.5, 2]);
});

test("it is as far below the words as the browser draws it", async () => {
  const lines = ["auto 1px", "auto 1.5px", "auto 2px", "auto 3px", "auto auto", "2px 1px", "3px 2px", "20% 1px"];
  const { below, away } = await both("b{text-decoration:underline #f00}", [12, 14, 16, 20, 24].flatMap((n) => lines.map((l) => `<b id="${l} at ${n}" style="font-size:${n}px;text-underline-offset:${l.split(" ")[0]};text-decoration-thickness:${l.split(" ")[1]}">nnnnnn</b>`)));
  const off = Object.keys(below).filter((id) => Math.abs(Number(below[id]) - Number(away[id])) > 0.51).map((id) => `${id}: ${below[id]} there, ${away[id]} here`);
  expect(off).toEqual([]);
  // To the half point where the browser chooses itself.
  const chosen = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([id]) => id.startsWith("auto")));
  expect(chosen(away)).toEqual(chosen(below));
});

test("the line of the element round the words is theirs, wherever the browser draws it", async () => {
  const boxes = ["inline", "block", "inline-block", "flex", "inline-flex", "grid", "inline-grid", "table", "inline-table", "table-cell", "flow-root", "list-item", "contents", "ruby", "ruby-text", "-webkit-box", "-webkit-inline-box"].map((d) => `display:${d}`);
  const { drawn, told } = await both("a{color:#fff;text-decoration:underline #f00 2px}", [...boxes, "float:left", "position:relative", "position:sticky", "position:absolute", "position:fixed", "display:block;overflow:hidden", "display:block;contain:content"].flatMap((own) => [
    `<a><b id="${own}" style="${own}">nnnnnn</b></a>`,
    `<a><i style="${own}"><b id="in ${own}">nnnnnn</b></i></a>`,
    `<a style="display:flex"><b id="in a flex, ${own}" style="${own}">nnnnnn</b></a>`,
    `<a style="${own}"><b id="in its own ${own}">nnnnnn</b></a>`,
  ]));
  expect(told).toEqual(drawn);
  // Some have it and some don't, or the page was wrong and not the reading right.
  expect(["display:block", "in display:inline-block", "in its own display:inline-block", "in its own display:contents"].map((id) => drawn[id])).toEqual([2, 0, 2, 0]);
  const { fields } = await read("a{text-decoration:underline 2px;text-underline-offset:3px}", '<a><span class="it">Words</span></a>');
  const outer = "the <a> round it has it";
  expect(fields).toMatchObject({ textDecoration: { value: "UNDERLINE", plain: outer }, textDecorationThickness: { value: 2, plain: outer }, textDecorationOffset: { value: 3, plain: outer } });
});

test("a thickness the CSS sets is told in its words, and the browser's own as that", async () => {
  const thickness = async (css: string) => (await read(`.it{${css}}`)).fields.textDecorationThickness;
  expect(await thickness("text-decoration:underline")).toEqual({ value: 1, plain: "the browser's own for letters of 14px" });
  expect(await thickness("text-decoration:underline 2px")).toEqual({ value: 2, plain: expect.stringMatching(/^text-decoration(-thickness)?: .*2px/) });
  expect(await thickness("text-decoration-line:underline;text-decoration-thickness:0.1em")).toEqual({ value: 1.4, plain: "text-decoration-thickness: 0.1em" });
  expect(await thickness("text-decoration-line:underline;text-decoration-thickness:20%")).toEqual({ value: 2.8, plain: "text-decoration-thickness: 20%" });
  // The font says how thick it is, and Figma asks the font too.
  expect(await thickness("text-decoration-line:underline;text-decoration-thickness:from-font")).toBeUndefined();
  expect(await thickness("")).toBeUndefined();
  const distance = async (css: string) => (await read(`.it{text-decoration-line:underline;${css}}`)).fields.textDecorationOffset;
  expect(await distance("")).toEqual({ value: 1, plain: "the browser's own for a line of 1px" });
  expect(await distance("text-underline-offset:25%")).toEqual({ value: 3.5, plain: "text-underline-offset: 25%" });
  expect(await distance("text-decoration-thickness:from-font")).toBeUndefined();
});

test("a line through words has no thickness and no distance: Figma keeps those for an underline", async () => {
  expect(await line("body{text-underline-offset:4px} .it{text-decoration:line-through 3px}")).toEqual(["STRIKETHROUGH", undefined, undefined]);
  expect(await line("body{text-underline-offset:4px} .it{text-decoration:underline 3px}")).toEqual(["UNDERLINE", 3, 4]);
});

test("a line nobody sees is none, and what Figma can't draw of one is said, once", async () => {
  expect(await line(".it{text-decoration:underline transparent}")).toEqual([undefined, undefined, undefined]);
  expect(await line("a{text-decoration:underline 2px} .it{text-decoration:underline rgb(0 0 0 / 0)}", '<a><span class="it">Words</span></a>')).toEqual(["UNDERLINE", 2, 1]);
  const notes = async (css: string, html?: string) => (await read(css, html)).notes;
  for (const css of ["color:#123;text-decoration:underline", "text-decoration:underline 3px", "text-decoration:line-through", "text-decoration:overline transparent"]) expect(await notes(`.it{${css}}`), css).toEqual([]);
  const own = (of: string) => [`The line under its words has a ${of} of its own; it is drawn plain, in the words' colour.`];
  expect(await notes(".it{text-decoration:underline red}")).toEqual(own("colour"));
  expect(await notes(".it{text-decoration:underline dotted}")).toEqual(own("pattern"));
  expect(await notes(".it{text-decoration:underline wavy red 2px}")).toEqual(own("colour and a pattern"));
  expect(await notes("a{color:red;text-decoration:underline} .it{color:blue}", '<a><span class="it">Words</span></a>')).toEqual(own("colour"));
  expect(await notes(".it{text-decoration:line-through 3px}")).toEqual(["The line through its words has a thickness of its own; it is drawn plain, in the words' colour."]);
});

test("Figma gives words one line, so another is said", async () => {
  const both = await read(".it{text-decoration:underline line-through}");
  expect([both.fields.textDecoration.value, both.notes]).toEqual(["UNDERLINE", ["Its words have a line through them too, which isn't drawn."]]);
  const nearest = await read("a{text-decoration:underline} .it{text-decoration:line-through}", '<a><span class="it">Words</span></a>');
  expect([nearest.fields.textDecoration.value, nearest.notes]).toEqual(["STRIKETHROUGH", ["Its words have a line under them too, which isn't drawn."]]);
  const over = await read(".it{text-decoration:overline}");
  expect([over.fields.textDecoration, over.notes]).toEqual([undefined, ["Its words have a line over them, which isn't drawn."]]);
  expect((await read("a{text-decoration:underline} .it{text-decoration:underline 2px}", '<a><span class="it">Words</span></a>')).notes).toEqual([]);
});

test("a text style is called by the thickness and the distance the CSS gives its line", async () => {
  const map = { key: "note", name: "Note", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "note", kind: "frame", layers: [{ name: "words", kind: "text", style: "Note" }] } } as unknown as PartMap;
  const font = `@font-face{font-family:"Fern Sans";src:url(data:font/woff2;base64,${readFileSync(new URL("../../../website/src/fonts/jetbrains-mono-latin-700.woff2", import.meta.url)).toString("base64")})}`;
  const named = async (css: string) => {
    const styles = new Map<string, TextStyle>();
    await layersOf({ page: await show(font + css), map, look: { Theme: "Light" }, variables: [], styles, parts: [] });
    return [...styles.values()].map((s) => [s.name, s.fields.textDecorationThickness?.value]);
  };
  expect(await named(".it{text-decoration:underline}")).toEqual([["Note, underlined", 1]]);
  expect(await named(".it{text-decoration:underline;text-underline-offset:4px}")).toEqual([["Note, underlined 4px below", 1]]);
  expect(await named(".it{text-decoration:underline 2px}")).toEqual([["Note, underlined 2px thick", 2]]);
  expect(await named(".it{text-decoration:underline 2px;text-underline-offset:4px}")).toEqual([["Note, underlined 2px thick, 4px below", 2]]);
  expect(await named("body{text-underline-offset:4px} .it{text-decoration:line-through}")).toEqual([["Note, struck through", undefined]]);
});

test("a thickness that is a token is tied to it", async () => {
  const thick = { key: "Size and type/thick", collection: "Size and type", name: "thick", type: "FLOAT", value: 2, css: "--thick", code: "2px", from: "", about: "", scopes: [] } as const;
  const { fields } = await tiesOf(await show(".it{text-decoration:underline var(--thick)}"), ".it", "text", [{ ...thick, scopes: [] }], "Light");
  expect(fields.textDecorationThickness).toEqual({ value: 2, tie: "Size and type/thick" });
});
