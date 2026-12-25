// What the skill measures, on small pages: a layer's values in Figma's words, and the token each comes from.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import { measure, type Measured } from "../scripts/measure.mjs";
import type { Variable } from "../scripts/kit-format.mjs";
import { boxOf, layersOf, type PartMap } from "../scripts/parts.mjs";
import { readTokens } from "../scripts/read-tokens.mjs";
import { probed, tiesOf } from "../scripts/ties.mjs";

let browser: Awaited<ReturnType<typeof openBrowser>>;
let variables: Variable[];
test.beforeAll(async () => {
  browser = await openBrowser();
  ({ variables } = await readTokens(browser, [{ url: page(""), root: ".it" }], dark));
});
test.afterAll(() => browser.close());
test.describe.configure({ mode: "serial" });

const TOKENS = `:root{--ink:#000000;--blue:#000000;--tint:rgb(0 0 0 / 0.05);--paper:#ffffff;--gap:12px;--pad:0.75rem;--round:50%;--two:2ch;--body:14px;--line:22px;
--bold:700;--mono:"JetBrains Mono",monospace;--fast:240ms;--ease:cubic-bezier(0.2,0,0,1);--dash:5 4;--sign:"~ %";--brand:var(--teal);--teal:#0d9488;}
[data-mode="night"]{--ink:#e4e4e4;--paper:#181818;--blue:#e4e4e4;}`;
const dark = { attribute: "data-mode", on: "night" };

/** A page with the tokens, this CSS, and one box. */
const page = (css: string, html = '<div class="it">Words</div>') =>
  `data:text/html,${encodeURIComponent(`<!doctype html><style>${TOKENS} body{font:var(--body)/var(--line) var(--mono);color:var(--ink)} .it{display:inline-flex} ${css}</style>${html}`)}`;
const show = (css: string, how: Partial<Parameters<typeof browser.show>[1]> = {}, html?: string) => browser.show(page(css, html), { root: ".it", dark, ...how });
const sizes = async (css: string, kind: "frame" | "text" | "shape" = "frame") => measure(await show(css), ".it", kind);
const ties = async (css: string, kind: "frame" | "text" | "shape" = "frame", theme: "Light" | "Dark" = "Light") => tiesOf(await show(css, { theme }), ".it", kind, variables, theme);
const tie = (m: Measured, field: string) => m.fields[field];

test("a 1.5px line is 1.5, and the box counts it", async () => {
  const p = await show(".it{border:1.5px solid var(--ink);box-sizing:border-box;padding:3px var(--gap);line-height:20px}");
  const m = await measure(p, ".it", "frame");
  expect(m.fields.strokeWeight.value).toBe(1.5);
  expect((await p.locator(".it").boundingBox())?.height).toBe(29);
});

test("a line that isn't drawn has no width", async () => {
  const m = await sizes(".it{border:5px none red;outline:5px none red}");
  expect(Object.keys(m.fields).filter((f) => f.startsWith("stroke"))).toEqual([]);
  expect(m.strokes).toEqual([]);
  expect(m.ring).toBeUndefined();
});

test("a line of no width is no line, on every side or on some", async () => {
  // Many a reset gives every box a solid line of nothing.
  const none = await sizes(".it{border:0 solid red}");
  expect([Object.keys(none.fields).filter((f) => f.startsWith("stroke")), none.strokes]).toEqual([[], []]);
  const under = await sizes(".it{border:0 solid red;border-bottom:2px solid var(--ink)}");
  expect([Object.keys(under.fields).filter((f) => f.startsWith("stroke")), under.strokes]).toEqual([["strokeBottomWeight"], [{ value: { r: 0, g: 0, b: 0, a: 1 }, plain: "border-bottom: 2px solid var(--ink)" }]]);
});

test("a line on one side is that side's", async () => {
  const m = await sizes(".it{border-bottom:1px solid var(--ink)}");
  expect(m.fields.strokeBottomWeight.value).toBe(1);
  expect(m.fields.strokeWeight).toBeUndefined();
});

test("a width and a height are a layer's own only when its CSS sets them", async () => {
  expect((await sizes("")).fields).not.toHaveProperty("width");
  expect((await sizes(".it{width:40px;min-height:24px}")).fields).toMatchObject({ width: { value: 40 }, minHeight: { value: 24 } });
  const wide = (await measure(await show(".it{position:absolute;max-width:calc(100% - 160px)} .in{position:relative;width:500px}", {}, '<div class="in"><div class="it">Words</div></div>'), ".it", "frame")).fields.maxWidth;
  expect(wide).toMatchObject({ value: 340, plain: expect.stringContaining("max-width: calc(100% - 160px)") });
});

test("words cut short, a box that hides what runs over, and a row pushed to its end", async () => {
  expect((await sizes(".it{display:block;width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}", "text")).fields.textTruncation).toMatchObject({ value: "ENDING", plain: expect.stringContaining("text-overflow: ellipsis") });
  expect((await sizes("", "text")).fields).not.toHaveProperty("textTruncation");
  expect((await sizes(".it{overflow:hidden}")).fields.overflow).toMatchObject({ value: "HIDDEN" });
  expect((await sizes("")).fields).not.toHaveProperty("overflow");
  const p = await show(".row{display:flex} .it{display:flex;margin-inline-start:auto}", {}, '<div class="row"><b>A</b><div class="it">Words</div></div>');
  expect((await measure(p, ".it", "frame")).fields.primaryAxisAlignItems.value).toBe("MAX");
  expect((await sizes(".it{display:flex}")).fields.primaryAxisAlignItems.value).toBe("MIN");
});

test("a tint is a second fill over the first", async () => {
  const m = await ties(".it{background:var(--paper);box-shadow:inset 0 0 0 100vmax var(--tint)}");
  expect(m.fills.map((f) => f.tie)).toEqual(["Colour light/paper", "Colour light/tint"]);
});

test("corners of another shape than round are said, where there are any", async () => {
  expect((await sizes(".it{border-radius:8px;corner-shape:scoop}")).notes).toEqual([expect.stringMatching(/^Its corners aren't round \(corner-shape\)/)]);
  expect((await sizes(".it{border-radius:0 0 8px 0;corner-bottom-right-shape:bevel}")).notes).toHaveLength(1);
  for (const css of ["border-radius:8px", "border-radius:8px;corner-shape:round", "corner-shape:squircle", "border-radius:0 8px;corner-top-left-shape:notch"]) expect((await sizes(`.it{${css}}`)).notes, css).toEqual([]);
});

test("a border or a ring written as a shadow is a line, tied to its tokens; one of nothing isn't mentioned", async () => {
  const none = "0 0 0 0 transparent, inset 0 0 0 0 red, 0 0 0 9px transparent";
  const m = await ties(`.it{border:0 solid red;border-radius:6px;box-shadow:${none}, 0 0 0 calc(var(--gap) - 10px) var(--blue), ${none}}`);
  expect([m.strokes.map((s) => s.tie), m.fields.strokeWeight.value, m.fields.strokeAlign.value, m.notes]).toEqual([["Colour light/blue"], 2, "OUTSIDE", []]);
  expect(m.fields.strokeWeight.plain).toContain("--gap");
  const gap = await ties(`.it{box-shadow:0 0 0 2px var(--paper), 0 0 0 var(--gap) var(--ink), 0 4px 8px red}`);
  expect([gap.strokes[0].tie, gap.rings!.map((r) => [r.strokes[0].tie, r.fields.strokeWeight.value, r.fields.offset.value])]).toEqual(["Colour light/paper", [["Colour light/ink", 10, 2]]]);
  // The outer line is a layer, which the box can't hide, so how far its shadow spreads can't be shown.
  expect([gap.shadows!.map((s) => [s.y.value, s.blur.value, s.spread.value]), gap.notes]).toEqual([[[4, 8, -2]], [expect.stringMatching(/^Its shadow reaches 2px further than in the browser: /)]]);
});

test("a layer whose words can't be drawn is named", async () => {
  const p = await show(".it{font-family:Georgia}");
  const map = { key: "note", name: "Note", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "note", kind: "frame", layers: [{ name: "words", kind: "text", style: "Note" }] } } as const;
  const drawing = layersOf({ page: p, map: map as unknown as PartMap, look: { Theme: "Light" }, variables, styles: new Map(), parts: [] });
  await expect(drawing).rejects.toThrow(/^words can't be drawn\. Georgia comes with a computer/);
});

test("a dark theme turned on by a class", async () => {
  const css = ":root{--ink:#000000} .dark{--ink:#e4e4e4} .it{color:var(--ink);font:16px/20px 'Fern Sans'}";
  const url = `data:text/html,${encodeURIComponent(`<!doctype html><style>${css}</style><div class="it">Words</div>`)}`;
  const own = (await readTokens(browser, [{ url, root: ".it" }], { class: "dark" })).variables;
  for (const [theme, value] of [["Light", 0], ["Dark", 228 / 255]] as const) {
    const m = await tiesOf(await browser.show(url, { root: ".it", dark: { class: "dark" }, theme }), ".it", "text", own, theme);
    expect(m.fills).toMatchObject([{ tie: `Colour ${theme.toLowerCase()}/ink`, value: { r: value } }]);
  }
});

test("the keyboard's ring is a layer of its own", async () => {
  const p = await show(".it:focus-visible{outline:2px solid var(--blue);outline-offset:3px}", { force: [{ selector: ".it", states: ["focus-visible"] }] });
  const m = await tiesOf(p, ".it", "frame", variables, "Light");
  expect(m.ring).toMatchObject({ fields: { strokeWeight: { value: 2 }, offset: { value: 3 } }, strokes: [{ tie: "Colour light/blue" }] });
});

test("the pointer over a part, without a pointer", async () => {
  const p = await show(".it:hover{color:var(--teal);text-decoration:underline;text-underline-offset:4px}", { force: [{ selector: ".it", states: ["hover"] }] });
  const m = await tiesOf(p, ".it", "text", variables, "Light");
  expect(m.fills[0].tie).toBe("Colour light/teal");
  expect(m.fields).toMatchObject({ textDecoration: { value: "UNDERLINE" }, textDecorationOffset: { value: 4 }, textDecorationThickness: { value: 1 } });
});

test("a state stays for every layer measured, not only the first", async () => {
  const p = await show(".it:hover{color:var(--teal)}", { force: [{ selector: ".it", states: ["hover"] }] }, '<div class="it"><b>Words</b></div>');
  for (const at of [".it", ".it b", ".it"]) expect((await tiesOf(p, at, "text", variables, "Light")).fills[0].tie).toBe("Colour light/teal");
});

test("a token is found through inherit, currentColor and a sum that changes nothing", async () => {
  const m = await ties(".it{border:1px solid currentColor;gap:calc(var(--gap) * 1);background:inherit} body{background:var(--paper)}");
  expect(m.strokes[0].tie).toBe("Colour light/ink");
  expect(tie(m, "itemSpacing").tie).toBe("Size and type/gap");
  expect(m.fills[0].tie).toBe("Colour light/paper");
});

test("two colours of one value are told apart", async () => {
  const m = await ties(".it{border:1px solid var(--blue);background:var(--ink)}");
  expect([m.strokes[0].tie, m.fills[0].tie]).toEqual(["Colour light/blue", "Colour light/ink"]);
});

test("in the dark, a value is tied to the dark collection and holds its value", async () => {
  const m = await ties(".it{background:var(--paper)}", "frame", "Dark");
  expect(m.fills[0]).toEqual({ value: { r: 24 / 255, g: 24 / 255, b: 24 / 255, a: 1 }, tie: "Colour dark/paper" });
});

test("text: its font, size, line, weight and colour", async () => {
  const m = await ties(".it{font-weight:var(--bold)}", "text");
  expect(m.fields).toEqual({
    fontFamily: { value: "JetBrains Mono", tie: "Size and type/mono" },
    fontSize: { value: 14, tie: "Size and type/body" },
    lineHeight: { value: 22, tie: "Size and type/line" },
    fontWeight: { value: 700, tie: "Size and type/bold" },
  });
  expect(m.fills).toEqual([{ value: { r: 0, g: 0, b: 0, a: 1 }, tie: "Colour light/ink" }]);
});

test("a line height the CSS doesn't set is Figma's own, and an inline part is as tall as its words", async () => {
  const p = await show(".it{display:inline;line-height:normal;font-family:'Fern Sans'}");
  expect((await tiesOf(p, ".it", "text", variables, "Light")).fields.lineHeight).toEqual({ value: "AUTO", plain: "line-height: normal" });
  expect((await boxOf(p, ".it")).height).toBeGreaterThan(10);
  expect((await tiesOf(p, ".it", "frame", variables, "Light")).over).toBeUndefined();
});

test("a round corner is tied", async () => {
  expect(tie(await ties(".it{border-radius:var(--round);width:12px;height:12px}"), "cornerRadius")).toEqual({ value: 9999, tie: "Size and type/round" });
});

test("a link is tied to the name the part uses, not to what it links to", async () => {
  expect((await ties(".it{background:var(--brand)}")).fills[0].tie).toBe("Colour light/brand");
  expect((await ties(".it{background:var(--teal)}")).fills[0].tie).toBe("Colour light/teal");
});

test("a value no single token holds is plain, and names what it comes from", async () => {
  const m = await ties(".it{gap:calc(var(--gap) + var(--pad));padding:calc(var(--gap) * 2) 3px}");
  expect(tie(m, "itemSpacing")).toEqual({ value: 24, plain: expect.stringMatching(/--gap and --pad.*gap: calc\(var\(--gap\) \+ var\(--pad\)\)/) });
  expect(tie(m, "paddingTop")).toEqual({ value: 24, plain: expect.stringContaining("--gap") });
  expect(tie(m, "paddingLeft")).toEqual({ value: 3, plain: expect.stringContaining("padding: calc(var(--gap) * 2) 3px") });
});

test("a drawing: its size, its lines as thick as they are shown, and its markup", async () => {
  const p = await show(".it{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2}", {}, '<svg class="it" viewBox="0 0 24 24"><path d="M0 0L24 24"/></svg>');
  const m = await tiesOf(p, ".it", "shape", variables, "Light");
  expect(m.fields).toMatchObject({ width: { value: 12 }, height: { value: 12 }, strokeWeight: { value: 1, plain: expect.stringContaining("24") } });
  expect(m.fills).toEqual([]);
  expect(m.strokes[0].tie).toBe("Colour light/ink");
  expect(m.path).toContain('viewBox="0 0 24 24"');
  expect(m.path).toContain('d="M0 0L24 24"');
});

test("every token is changed in turn, or named among those that can't be", async () => {
  const p = await show("");
  const { changed, unchanged } = await probed(p, variables);
  expect([...changed, ...unchanged].sort()).toEqual([...new Set(variables.map((v) => v.css))].sort());
  expect(unchanged).toEqual([]);
});

test("the page is left as it was", async () => {
  const p = await show(".it{background:var(--paper);gap:var(--gap)}");
  await p.evaluate(() => document.documentElement.style.setProperty("--gap", "9px"));
  const state = () => p.evaluate(() => [document.documentElement.getAttribute("style"), document.querySelector(".it")?.getAttribute("style"), getComputedStyle(document.querySelector(".it")!).columnGap]);
  const before = await state();
  await tiesOf(p, ".it", "frame", variables, "Light");
  expect(await state()).toEqual(before);
});

test("the keyboard is on what can have it: a field's input has the ring, and what is round it knows", async () => {
  const css = ".it:focus-within{color:var(--teal)} input:focus-visible{outline:2px solid var(--blue);outline-offset:3px}";
  const p = await show(css, { force: [{ selector: ".it", states: ["focus-visible"] }] }, '<label class="it">Words<input value="More"></label>');
  expect((await tiesOf(p, ".it", "frame", variables, "Light")).ring).toBeUndefined();
  expect((await tiesOf(p, ".it input", "frame", variables, "Light")).ring).toMatchObject({ fields: { strokeWeight: { value: 2 }, offset: { value: 3 } }, strokes: [{ tie: "Colour light/blue" }] });
  expect((await tiesOf(p, ".it", "text", variables, "Light")).fills[0].tie).toBe("Colour light/teal");
});

test("what has the keyboard has :focus too, as in a browser: a ring its reset takes off there isn't drawn", async () => {
  const css = ".it:focus{outline:none} .it:focus-visible{box-shadow:0 0 0 3px var(--blue)}";
  const p = await show(css, { force: [{ selector: ".it", states: ["focus-visible"] }] }, '<button class="it">Words</button>');
  expect(await p.evaluate(() => getComputedStyle(document.querySelector(".it")!).outlineStyle)).toBe("none");
  expect((await tiesOf(p, ".it", "frame", variables, "Light")).ring).toBeUndefined();
});

test("words cut short after some lines say after how many", async () => {
  const m = await sizes(".it{display:-webkit-box;width:80px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2}", "text");
  expect(m.fields).toMatchObject({ textTruncation: { value: "ENDING" }, maxLines: { value: 2, plain: "-webkit-line-clamp: 2" } });
});

test("the keyboard's ring is as round as the browser draws it: by the box's corner, its distance and its line", async () => {
  const ring = async (css: string) => {
    const { cornerRadius, topLeftRadius, topRightRadius } = (await sizes(`.it{outline:2px solid red;outline-offset:3px;${css}}`)).ring!.fields;
    return [cornerRadius, topLeftRadius, topRightRadius].map((v) => v?.value);
  };
  expect(await ring("border-radius:8px")).toEqual([13, undefined, undefined]);
  expect(await ring("border-radius:8px 0 0 8px")).toEqual([undefined, 13, 0]);
  expect(await ring("border-radius:50%;width:20px;height:20px")).toEqual([9999, undefined, undefined]);
  expect(await ring("")).toEqual([undefined, undefined, undefined]);
  expect((await sizes(".it{outline:2px dashed red}")).notes).toEqual([expect.stringMatching(/isn't solid/)]);
});

test("a space between letters given as a share of their size is that many pixels", async () => {
  expect((await sizes(".it{font-size:20px;letter-spacing:10%}", "text")).fields.letterSpacing).toEqual({ value: 2, plain: "letter-spacing: 10%" });
});

test("words that start at the right, and a row set to the right, stand there", async () => {
  expect((await sizes(".it{direction:rtl}", "text")).fields.textAlignHorizontal?.value).toBe("RIGHT");
  expect((await sizes(".it{display:flex;justify-content:right}")).fields.primaryAxisAlignItems.value).toBe("MAX");
});

test("half of a box that isn't square is an oval, which Figma's corners can't draw", async () => {
  expect((await sizes(".it{width:80px;height:20px;border-radius:50%}")).notes).toEqual([expect.stringMatching(/oval/)]);
  expect((await sizes(".it{width:20px;height:20px;border-radius:50%}")).notes).toEqual([]);
});

test("a value is tied to the token the part names, also when that one is made from another", async () => {
  const url = page(":root{--radius-md:calc(var(--gap) - 4px);--ink-soft:color-mix(in srgb,var(--ink),white 50%)} .it{border-radius:var(--radius-md);background:var(--ink-soft);padding:calc(var(--radius-md) + var(--gap))}");
  const own = (await readTokens(browser, [{ url, root: ".it" }], dark)).variables;
  const m = await tiesOf(await browser.show(url, { root: ".it", dark }), ".it", "frame", own, "Light");
  expect([m.fields.cornerRadius.tie, m.fills[0].tie]).toEqual(["Size and type/radius-md", "Colour light/ink-soft"]);
  // A sum of the two is neither's.
  expect(m.fields.paddingLeft).toEqual({ value: 20, plain: expect.stringMatching(/^worked out from/) });
});

test("a sum that comes to a token's own value today isn't the token's", async () => {
  // With --gap at 20px it would be 4.
  const m = await ties(".it{padding:calc(24px - var(--gap));gap:calc(var(--gap) / 2 + 6px)}");
  for (const field of ["paddingLeft", "itemSpacing"]) expect(tie(m, field)).toEqual({ value: 12, plain: expect.stringMatching(/^worked out from --gap/) });
});
