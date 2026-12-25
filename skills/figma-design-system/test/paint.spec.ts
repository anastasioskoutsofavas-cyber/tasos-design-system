// What isn't one colour: gradients, soft shadows and squarish corners, in numbers Figma draws the same from.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import type { Layer, Rgba, TextStyle, Variable } from "../scripts/kit-format.mjs";
import { layersOf, type MapLayer } from "../scripts/parts.mjs";
import { readTokens } from "../scripts/read-tokens.mjs";
import { tiesOf } from "../scripts/ties.mjs";

const dark = { class: "dark" };
const TOKENS = ":root{--ink:#111111;--red:#cc0000;--sky:oklch(0.7 0.15 240);--none:transparent;--soft:4px;--round:10px;--lift:0 1px 2px #00000040} .dark{--ink:#eeeeee;--red:#ff0000;--sky:oklch(0.5 0.15 240)}";
const page = (css: string, html: string) =>
  `data:text/html,${encodeURIComponent(`<!doctype html><style>${TOKENS} *{margin:0;box-sizing:border-box} body{font:16px/20px "Fern Sans"} .it{width:80px;height:40px} ${css}</style>${html}`)}`;

let browser: Awaited<ReturnType<typeof openBrowser>>;
let variables: Variable[];
test.beforeAll(async () => {
  browser = await openBrowser();
  ({ variables } = await readTokens(browser, [{ url: page("", '<i class="it"></i>'), root: ".it" }], dark));
});
test.afterAll(() => browser.close());

const show = (css: string, html = '<div class="it"></div>') => browser.show(page(css, html), { root: ".it", dark });
const box = async (css: string, html?: string) => tiesOf(await show(css, html), ".it", "frame", variables, "Light");
const drawn = async (css: string, html: string, layers: MapLayer[]) =>
  layersOf({
    page: await show(css, html), look: { Theme: "Light" }, variables, styles: new Map<string, TextStyle>(), parts: [],
    map: { key: "it", name: "It", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "it", kind: "frame", layers } },
  });

type Paint = NonNullable<Layer["fills"]>[number];
/** What Figma shows of a fill at a point, from 0 to 1 each way: it mixes red, green, blue and what shows of them each by itself. */
function at(f: Paint, x: number, y: number): Rgba {
  if (!("stops" in f)) return f.value;
  const t = Math.min(1, Math.max(0, f.across * x + f.down * y + f.start));
  const after = f.stops.findIndex((s) => s.at > t);
  const [a, b] = after < 0 ? [f.stops.at(-1)!, f.stops.at(-1)!] : [f.stops[Math.max(0, after - 1)], f.stops[after]];
  const by = b.at > a.at ? (t - a.at) / (b.at - a.at) : 0;
  const mix = (k: keyof Rgba) => a.value[k] + (b.value[k] - a.value[k]) * Math.min(1, Math.max(0, by));
  return { r: mix("r"), g: mix("g"), b: mix("b"), a: mix("a") };
}

test("a gradient has the colours the browser paints, at any angle, from any stops, whatever it mixes them in", async () => {
  test.setTimeout(60_000);
  for (const css of [
    "background:linear-gradient(red, blue)",
    "background:linear-gradient(to right, red, blue)",
    "background:linear-gradient(30deg, red, lime 30%, blue)",
    "background:linear-gradient(-120deg, red, lime 30%, blue)",
    "background:linear-gradient(to top right, red, blue)",
    "background:linear-gradient(to left, red, white, blue 60px)",
    "background:linear-gradient(90deg, red -20%, blue 140%)",
    "background:linear-gradient(to right, red 0 33%, lime 33% 70%, blue 70%)",
    "background:linear-gradient(to right, transparent, blue)",
    "background:linear-gradient(to right, red, transparent, blue)",
    "background:linear-gradient(to right, rgb(255 0 0 / .1), blue)",
    "background:linear-gradient(in oklab to right, red, blue)",
    "background:linear-gradient(in oklch longer hue to right, red, blue)",
    "background:linear-gradient(oklch(0.64 0.2 260), oklch(0.57 0.23 20))",
    "background:linear-gradient(to right, red, blue);border:8px solid #0008;background-origin:border-box",
    "background:linear-gradient(to right, red, blue);border:8px solid black",
    "background:linear-gradient(to right, red, blue) 100% 0/200% 100%",
    "background:linear-gradient(to right, #f008, #f000), linear-gradient(blue, lime), gold",
  ]) {
    const p = await show(`.it{${css}}`);
    const m = await tiesOf(p, ".it", "frame", [], "Light");
    expect([css, m.notes]).toEqual([css, []]);
    const png = (await p.locator(".it").screenshot({ animations: "disabled" })).toString("base64");
    const points = [0.07, 0.21, 0.4, 0.52, 0.66, 0.81, 0.93].flatMap((x) => [0.12, 0.45, 0.88].map((y) => [x, y]));
    const seen = await p.evaluate(async ({ png, points }) => {
      const i = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
      await i.decode();
      const c = Object.assign(document.createElement("canvas"), { width: i.width, height: i.height }).getContext("2d")!;
      c.drawImage(i, 0, 0);
      return points.map(([x, y]) => {
        const [px, py] = [Math.floor(x * i.width), Math.floor(y * i.height)];
        return { x: (px + 0.5) / i.width, y: (py + 0.5) / i.height, rgb: [...c.getImageData(px, py, 1, 1).data].slice(0, 3) };
      });
    }, { png, points });
    const edge = /border:8px/.test(css);
    for (const { x, y, rgb } of seen) {
      if (edge && (x < 0.1 || x > 0.9 || y < 0.2 || y > 0.8)) continue;
      const ours = m.fills.reduce((under, f) => {
        const c = at(f, x, y);
        return [c.r, c.g, c.b].map((v, k) => v * c.a + under[k] * (1 - c.a));
      }, [1, 1, 1]);
      const off = Math.max(...rgb.map((v, k) => Math.abs(v - ours[k] * 255)));
      expect(off, `${css} at ${x}, ${y}: ${rgb} there, ${ours.map((v) => Math.round(v * 255))} here`).toBeLessThan(7);
    }
  }
});

test("each colour of a gradient is tied to the token it comes from, and what the browser mixes between two isn't", async () => {
  const [near] = (await box(".it{background:linear-gradient(var(--ink), var(--red) 40%, transparent)}")).fills;
  if (!("stops" in near)) throw new Error("not a gradient");
  expect([near.across, near.down, near.start]).toEqual([0, 1, 0]);
  expect(near.stops.map((s) => [s.at, s.tie])).toEqual([[0, "Colour light/ink"], [0.4, "Colour light/red"], [1, undefined]]);
  // Nothing shows there, in the colour beside it: Figma would mix it with black.
  expect(near.stops[2]).toMatchObject({ value: { r: 0.8, g: 0, b: 0, a: 0 }, plain: expect.stringContaining("var(--red) 40%, transparent") });
  const [far] = (await box(".it{background:linear-gradient(in oklab, var(--red), var(--sky))}")).fills;
  if (!("stops" in far)) throw new Error("not a gradient");
  expect([far.stops[0].tie, far.stops.at(-1)!.tie]).toEqual(["Colour light/red", "Colour light/sky"]);
  expect(far.stops.slice(1, -1).length).toBeGreaterThan(0);
  for (const s of far.stops.slice(1, -1)) expect(s.plain).toMatch(/browser mixes.*oklab/);
});

test("a gradient of one colour is that colour, and one nobody sees is nothing", async () => {
  expect((await box(".it{background:linear-gradient(var(--red), var(--red)), var(--ink)}")).fills.map((f) => !("stops" in f) && f.tie)).toEqual(["Colour light/ink", "Colour light/red"]);
  expect((await box(".it{background:linear-gradient(var(--none), #0000)}")).fills).toEqual([]);
});

for (const [what, css, says] of [
  ["a round one", "radial-gradient(red, blue)", /radial-gradient.*isn't drawn/],
  ["one that goes round", "conic-gradient(red, blue)", /conic-gradient.*isn't drawn/],
  ["one that starts again", "repeating-linear-gradient(red, blue 5px)", /repeating-linear-gradient.*isn't drawn/],
  ["a picture", "url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)", /url.*isn't drawn/],
  ["one in small pieces", "linear-gradient(red, blue) 0 0/10px 10px", /background-size/],
  ["one at the foot of its box", "linear-gradient(red, blue) 0 100%/100% 2px no-repeat", /background-size/],
] as const) {
  test(`a background that isn't one straight gradient over the box is said: ${what}`, async () => {
    const m = await box(`.it{background:${css}}`);
    expect([m.fills, m.notes]).toEqual([[], [expect.stringMatching(says)]]);
  });
}

test("words a gradient is cut to are filled with it, from their element's edge to edge", async () => {
  const words: MapLayer = { name: "words", kind: "text", at: "b", style: "It" };
  const cut = "display:inline-block;padding:0 10px;background:linear-gradient(to right, var(--red), var(--ink));background-clip:text";
  for (const clear of ["color:transparent", "-webkit-text-fill-color:transparent"]) {
    const p = await show(`b{${cut};${clear}}`, '<div class="it"><b>Hello</b></div>');
    const wide = await p.locator("b").evaluate((e) => e.getBoundingClientRect().width);
    const m = await tiesOf(p, "b", "text", variables, "Light");
    const [fill] = m.fills;
    if (!("stops" in fill)) throw new Error("not a gradient");
    expect([m.fills.length, m.notes, fill.stops.map((s) => s.tie)]).toEqual([1, [], ["Colour light/red", "Colour light/ink"]]);
    expect(fill.start).toBeCloseTo(10 / wide, 3);
    expect(fill.across + fill.start).toBeCloseTo((wide - 10) / wide, 3);
  }
  // Those in an element of their own have none: the colour is that of the one round it.
  const inner = await tiesOf(await show(`b{${cut};color:transparent}`, '<div class="it"><b><span>Hello</span></b></div>'), "b span", "text", variables, "Light");
  expect(inner.notes).toEqual([expect.stringMatching(/<b> round it.*background-clip.*isn't drawn/)]);
  // Their box has none of it.
  const tree = await drawn(`b{${cut};color:transparent}`, '<div class="it"><b>Hello</b></div>', [{ name: "box", kind: "frame", at: "b", layers: [words] }]).catch((e: Error) => e);
  if (tree instanceof Error) expect(tree.message).toMatch(/Fern Sans/);
  expect((await tiesOf(await show(`b{${cut};color:transparent}`, '<div class="it"><b>Hello</b></div>'), "b", "frame", variables, "Light")).fills).toEqual([]);
});

const cast = (m: { shadows?: Layer["shadows"] }) => (m.shadows ?? []).map(({ x, y, blur, spread, inside }) => [x.value, y.value, blur.value, spread.value, ...(inside ? ["inside"] : [])]);

test("a soft or moved shadow is a shadow, the one on top first, each colour and size tied to its token", async () => {
  const m = await box(".it{background:red;box-shadow:inset 0 1px 0 0 var(--ink), 0 2px var(--soft) 0 var(--red), 0 0 0 0 #000}");
  expect(cast(m)).toEqual([[0, 1, 0, 0, "inside"], [0, 2, 4, 0]]);
  expect(m.shadows!.map((s) => s.colour.tie)).toEqual(["Colour light/ink", "Colour light/red"]);
  expect([m.shadows![1].blur.tie, m.notes, m.strokes]).toEqual(["Size and type/soft", [], []]);
  expect((await box(".it{background:red;box-shadow:var(--lift)}")).shadows![0].y.plain).toContain("var(--lift)");
  expect((await box(".it{background:red;box-shadow:0 1px 2px var(--none)}")).shadows).toBeUndefined();
});

test("a shadow reaches as far as in a browser, though Figma casts its box's line too, and one inside starts within the border", async () => {
  // The line round it is a shadow of the code's: 1px outside.
  const lined = await box(".it{background:red;box-shadow:0 0 0 1px var(--ink), 0 1px 2px 0 var(--red)}");
  expect([cast(lined), lined.fields.strokeWeight.value, lined.fields.strokeAlign.value]).toEqual([[[0, 1, 2, -1]], 1, "OUTSIDE"]);
  const inside = await box(".it{background:red;border:2px solid blue;box-shadow:inset 0 1px 3px 0 var(--ink)}");
  expect(cast(inside)).toEqual([[0, 1, 3, 2, "inside"]]);
  // Figma shows how far one spreads only on a box that hides what runs over its edge.
  for (const m of [lined, inside]) expect([m.fields.overflow.value, m.notes]).toEqual(["HIDDEN", []]);
  expect((await box(".it{background:red;box-shadow:0 1px 2px var(--red)}")).fields.overflow).toBeUndefined();
});

test("a box something sticks out of keeps it, and says how far its shadow would spread", async () => {
  const m = await box(".it{position:relative;background:red;box-shadow:0 4px 6px -1px var(--ink)} b{position:absolute;right:-4px;top:-4px;width:8px;height:8px;background:blue}", '<div class="it"><b></b></div>');
  expect([cast(m), m.fields.overflow]).toEqual([[[0, 4, 6, -1]], undefined]);
  expect(m.notes).toEqual([expect.stringMatching(/^Its shadow reaches 1px further than in the browser: .* runs over its edge/)]);
  // So does its own ring.
  expect((await box(".it{background:red;outline:2px solid var(--ink);box-shadow:0 4px 6px -1px var(--ink)}")).notes).toHaveLength(1);
});

test("a box with nothing painted casts its shadow all the same", async () => {
  const m = await box(".it{border:1px solid var(--ink);box-shadow:0 1px 2px var(--red)}");
  expect(m.fills).toEqual([{ value: { r: 1, g: 1, b: 1, a: 0.01 }, plain: expect.stringMatching(/nobody sees.*casts/) }]);
  expect(cast(m)).toEqual([[0, 1, 2, 0]]);
});

test("squarish corners are a smaller corner, smoothed; other shapes are said", async () => {
  const corners = async (css: string) => {
    const { fields, notes } = await box(`.it{width:36px;height:18px;background:red;corner-shape:squircle;${css}}`);
    return [fields.cornerRadius?.value, fields.topLeftRadius?.value, fields.cornerSmoothing?.value].map((v) => v === undefined ? v : Math.round(Number(v) * 1000) / 1000).concat(notes as never);
  };
  // From where the corner is halfway round, which is where the eye has it.
  expect(await corners("border-radius:4px")).toEqual([2.173, undefined, 0.841]);
  // A corner that doesn't fit is made to first.
  expect(await corners("border-radius:var(--round)")).toEqual([4.889, undefined, 0.841]);
  expect(await corners("border-radius:4px 2px 2px 2px")).toEqual([undefined, 2.173, 0.841]);
  expect(await corners("border-radius:4px;corner-shape:round")).toEqual([4, undefined, undefined]);
  expect(await corners("border-radius:4px;corner-shape:square")).toEqual([undefined, undefined, undefined]);
  expect(await corners("border-radius:4px;corner-shape:bevel")).toEqual([4, undefined, undefined, expect.stringMatching(/corner-shape.*drawn round/)]);
  expect(await corners("border-radius:4px;corner-shape:squircle round")).toEqual([4, undefined, undefined, expect.stringMatching(/corner-shape.*drawn round/)]);
  // The line round it has the same corners.
  const ring = await box(".it{background:red;border-radius:4px;corner-shape:squircle;outline:2px solid var(--ink);outline-offset:2px}");
  expect(ring.ring!.fields.cornerSmoothing.value).toBeCloseTo(0.841, 3);
});
