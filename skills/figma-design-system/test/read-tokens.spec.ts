// Tokens read from the page itself: whatever way the CSS is written, each is what the browser makes of it, a link where
// it names another, or listed with the reason it can't be a variable.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import { readTokens, sameInBoth } from "../scripts/read-tokens.mjs";
import { tiesOf } from "../scripts/ties.mjs";

let browser: Awaited<ReturnType<typeof openBrowser>>;
test.beforeAll(async () => void (browser = await openBrowser()));
test.afterAll(() => browser.close());

const night = { attribute: "data-mode", on: "night" };
const page = (css: string) => `data:text/html,${encodeURIComponent(`<!doctype html><style>${css}</style><div class="it">Words</div>`)}`;
async function read(css: string | string[], dark: Parameters<typeof readTokens>[2] = night) {
  const { variables, skipped } = await readTokens(browser, [css].flat().map((c) => ({ url: page(c), root: ".it" })), dark);
  return { variables, skipped, of: (key: string) => variables.find((v) => v.key === key), why: (css: string) => skipped.find((s) => s.css === css)?.reason };
}
const rgb = (r: number, g: number, b: number, a = 1) => ({ r: r / 255, g: g / 255, b: b / 255, a });
const PAGE = "--page:#ffffff;";
const DARK = '[data-mode="night"]{--page:#000000}';

test("a variable that names another is a link to it, in each theme to its own", async () => {
  const { of } = await read(`:root{--teal-600:#0d9488;--teal-300:#5eead4;--brand:var( --teal-600 );--edge:var(--teal-600, red)} [data-mode="night"]{--brand:var(--teal-300)}`);
  expect(of("Colour light/brand")).toMatchObject({ value: { link: "Colour light/teal-600" }, type: "COLOR", css: "--brand", code: "var( --teal-600 )", collection: "Colour light", name: "brand" });
  expect(of("Colour dark/brand")).toMatchObject({ value: { link: "Colour dark/teal-300" }, code: "var(--teal-300)" });
  expect(of("Colour dark/edge")?.value).toEqual({ link: "Colour dark/teal-600" });
  expect(of("Colour light/teal-600")).toMatchObject({ value: rgb(13, 148, 136), name: "teal/600", code: "#0d9488" });
});

test("rules in layers, nested rules, the light theme's own selector and !important are read as the browser reads them", async () => {
  const { of } = await read(`@layer base,theme; @layer theme{:root{--a:#111111}} @layer base{:root{--a:#222222;--b:#333333;&[data-mode="night"]{--b:#444444}}}
    :root[data-mode="day"]{--c:#555555} :root[data-mode="night"]{--c:#666666} :root{--d:#777777!important} html:root{--d:#888888}`, { ...night, off: "day" });
  expect(["a", "b", "c", "d"].map((n) => of(`Colour light/${n}`)?.code)).toEqual(["#111111", "#333333", "#555555", "#777777"]);
  expect(["a", "b", "c", "d"].map((n) => of(`Colour dark/${n}`)?.code)).toEqual(["#111111", "#444444", "#666666", "#777777"]);
});

test("a rule that isn't the root's, or only looks like the dark one, changes nothing", async () => {
  const { variables, of } = await read(":root{--page:#ffffff} .dark{--page:#000000} .dark .card{--page:#333333} .darker{--page:#ff0000} .card{--own:#123456} @media print{:root{--page:#eeeeee}} *{--reset:#010101}", { class: "dark" });
  expect(of("Colour dark/page")?.value).toEqual(rgb(0, 0, 0));
  expect(variables.map((v) => v.css)).toEqual(["--page", "--page"]);
});

test("every way to write a colour comes out as one Figma can hold", async () => {
  const { of, why } = await read(`:root{${PAGE}--named:white;--short:#0f08;--hue:hsl(222 47% 11%);--raw:222 47% 11%;--ok:oklch(0.6 0.2 30 / 50%);--mix:color-mix(in srgb, #000000, #ffffff);--none:transparent;--own:currentColor;--scheme:light-dark(#ffffff,#000000)} ${DARK}`);
  expect(of("Colour light/named")?.value).toEqual(rgb(255, 255, 255));
  expect(of("Colour light/short")?.value).toMatchObject({ r: 0, g: 1, b: 0, a: expect.closeTo(136 / 255, 2) });
  expect(of("Colour light/hue")?.value).toEqual(rgb(15, 23, 41));
  expect(of("Colour light/raw")).toMatchObject({ value: rgb(15, 23, 41), code: "222 47% 11%" });
  expect(of("Colour light/ok")?.value).toMatchObject({ r: expect.closeTo(0.87, 1), g: expect.closeTo(0.24, 1), b: expect.closeTo(0.18, 1), a: 0.5 });
  expect(of("Colour light/mix")?.value).toMatchObject({ r: expect.closeTo(0.5, 2) });
  expect(of("Colour light/none")?.value).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  expect(why("--own")).toContain("currentColor");
  // A colour outside what a screen's own space holds is the nearest it does.
  expect((await read(`:root{${PAGE}--wild:oklch(0.7 0.4 150)} ${DARK}`)).of("Colour light/wild")?.value).toMatchObject({ r: 0 });
});

test("a colour written in hsl or oklch, or as three bare numbers, is tied where a part uses it", async () => {
  const css = `:root{${PAGE}--hue:hsl(222.2 47.4% 11.2%);--ok:oklch(0.6 0.2 30);--raw:210 40% 96.1%} ${DARK} .it{font:16px/20px 'Fern Sans';background:var(--ok);color:var(--hue);border:1px solid hsl(var(--raw))}`;
  const { variables } = await read(css);
  const shown = await browser.show(page(css), { root: ".it", dark: night });
  const box = await tiesOf(shown, ".it", "frame", variables, "Light");
  expect([box.fills[0].tie, box.strokes[0].tie]).toEqual(["Colour light/ok", "Colour light/raw"]);
  expect((await tiesOf(shown, ".it", "text", variables, "Light")).fills[0].tie).toBe("Colour light/hue");
});

test("a size is the number it comes to on the page, sums and the page's own rem included", async () => {
  const { of } = await read(`html{font-size:62.5%} :root{${PAGE}--space-1:1.6rem;--space-2:calc(var(--space-1) * 2);--space-3:clamp(4px, 1rem, 2rem);--fast:240ms;--slow:calc(1s + 60ms);--weight:700;--half:calc(1 / 2);--pull:-4px} ${DARK}`);
  expect(["space-1", "space-2", "space-3", "fast", "slow", "weight", "half", "pull"].map((n) => of(`Size and type/${n}`)?.value)).toEqual([16, 32, 10, 240, 1060, 700, 0.5, -4]);
  expect(of("Size and type/space-2")).toMatchObject({ code: "calc(var(--space-1) * 2)", name: "space/2", scopes: ["GAP"] });
});

test("half of a corner is round, and half of anything else is no number", async () => {
  const { of, why } = await read(`:root{${PAGE}--radius-full:50%;--card-max:80%;--pill:var(--radius-full)} ${DARK}`);
  expect(of("Size and type/radius-full")).toMatchObject({ value: 9999, scopes: ["CORNER_RADIUS"] });
  expect(of("Size and type/pill")?.value).toEqual({ link: "Size and type/radius-full" });
  expect(why("--card-max")).toContain("80%");
});

test("fonts, and words in quotes", async () => {
  const { of, why } = await read(`:root{${PAGE}--font-body:"Inter", sans-serif;--sign:"~ %";--font-ui:system-ui, sans-serif} ${DARK}`);
  expect(of("Size and type/font-body")).toMatchObject({ value: "Inter", type: "STRING", scopes: ["FONT_FAMILY"] });
  expect(of("Size and type/sign")?.value).toBe("~ %");
  expect(why("--font-ui")).toContain("system-ui");
});

test("a token is offered only where Figma takes its kind: words with a number's name, or a number with a font's, are not", async () => {
  const { of } = await read(`:root{${PAGE}--border-style:solid;--font-lg:18px;--text-opacity:0.6;--text-lg:18px;--sign-size:"M"} ${DARK}`);
  expect(["border-style", "font-lg", "text-opacity", "text-lg", "sign-size"].map((n) => [of(`Size and type/${n}`)?.type, of(`Size and type/${n}`)?.scopes])).toEqual([
    ["STRING", []], ["FLOAT", []], ["FLOAT", ["OPACITY"]], ["FLOAT", ["FONT_SIZE"]], ["STRING", []],
  ]);
});

test("a value for each screen width is a variable each, however the width is written, and so is a link to it", async () => {
  const { variables, of } = await read(`:root{${PAGE}--gutter:16px;--pad:var(--gutter);--gap:8px;--same:1px} ${DARK}
    @media (min-width:48em){:root{--gutter:24px;--same:1px}} @media screen and (min-width:1200px){:root{--gutter:32px;@media (width < 1500px){--gap:12px}}} @media (max-width:499.98px){:root{--gap:4px}}`);
  const sizes = (css: string) => variables.filter((v) => v.css === css).map((v) => [v.key, v.name, v.value]);
  expect(sizes("--gutter")).toEqual([["Size and type/gutter", "gutter/0", 16], ["Size and type/gutter@768", "gutter/768", 24], ["Size and type/gutter@1200", "gutter/1200", 32]]);
  expect(sizes("--pad").map(([, , v]) => v)).toEqual([{ link: "Size and type/gutter" }, { link: "Size and type/gutter@768" }, { link: "Size and type/gutter@1200" }]);
  expect(sizes("--gap")).toEqual([["Size and type/gap", "gap/0", 4], ["Size and type/gap@500", "gap/500", 8], ["Size and type/gap@1200", "gap/1200", 12], ["Size and type/gap@1500", "gap/1500", 8]]);
  expect(of("Size and type/same")).toMatchObject({ name: "same", value: 1 });
});

test("a colour can differ by width too, in either theme", async () => {
  const { variables } = await read(`:root{--page:#ffffff} [data-mode="night"]{--page:#000000} @media (min-width:900px){[data-mode="night"]{--page:#111111}}`);
  expect(variables.map((v) => [v.key, v.code])).toEqual([["Colour light/page", "#ffffff"], ["Colour dark/page", "#000000"], ["Colour light/page@900", "#ffffff"], ["Colour dark/page@900", "#111111"]]);
});

test("a token's key stays its own when another token, or a width, is added beside it", async () => {
  const keyed = async (css: string) => (await read(`:root{${PAGE}${css}} ${DARK}`)).variables.filter((v) => v.css === "--card-width").map((v) => [v.key, v.name]);
  expect(await keyed("--card-width:320px")).toEqual([["Size and type/card-width", "card-width"]]);
  expect(await keyed("--card-width:320px;--card-pad:8px")).toEqual([["Size and type/card-width", "card/width"]]);
  expect(await keyed("--card-width:320px} @media (min-width:900px){:root{--card-width:400px}")).toEqual([["Size and type/card-width", "card-width/0"], ["Size and type/card-width@900", "card-width/900"]]);
});

test("two names never become one, and one Figma would refuse is written so it won't", async () => {
  const { variables } = await read(`:root{${PAGE}--space-0\\.5:2px;--space-0:0px;--gap:1px;--gap-0:3px;--gap-1:4px} ${DARK} @media (min-width:900px){:root{--gap:2px}}`);
  const names = variables.filter((v) => v.collection === "Size and type").map((v) => v.name);
  expect(new Set(names).size).toBe(names.length);
  expect(names.filter((n) => /[.{}\\]/.test(n))).toEqual([]);
  expect(variables.find((v) => v.key === "Size and type/space-0.5")?.value).toBe(2);
});

test("whatever isn't a variable is listed, with its reason", async () => {
  const { skipped } = await read(`:root{${PAGE}--odd:calc(1px + 1em);--follows:var(--odd);--lost:var(--nowhere);--wide:50vw;--shadow:0 1px 2px #000;--dash:5 4;--line:1px;--here:1px} ${DARK} [data-mode="night"]{--line:2px;--only:#123456}`);
  expect(skipped.map((s) => [s.css, s.reason])).toEqual([
    ["--odd", expect.stringContaining("calc(1px + 1em)")],
    ["--follows", expect.stringMatching(/--odd.*calc\(1px \+ 1em\)/)],
    ["--lost", expect.stringContaining("--nowhere, which isn't set")],
    ["--wide", expect.stringContaining("50vw")],
    ["--shadow", expect.stringContaining("0 1px 2px #000")],
    ["--dash", expect.stringContaining("several numbers")],
    ["--line", expect.stringMatching(/1px.*light.*2px.*dark/)],
    ["--only", expect.stringMatching(/only in the dark/)],
  ]);
});

test("tokens that only one part's example loads are read too", async () => {
  const { of } = await read([`:root{${PAGE}} ${DARK}`, `:root{${PAGE}--card-edge:var(--page)} ${DARK}`]);
  expect(of("Colour dark/card-edge")?.value).toEqual({ link: "Colour dark/page" });
});

test("a theme that follows only the computer's own setting is read, and measured, in both", async () => {
  const css = `:root{${PAGE}--copy:#111111} @media (prefers-color-scheme: dark){:root{--page:#000000;--copy:#eeeeee}} .it{background:var(--page)}`;
  const { of } = await read(css, "computer");
  expect(["light/page", "dark/page", "light/copy", "dark/copy"].map((k) => of(`Colour ${k}`)?.code)).toEqual(["#ffffff", "#000000", "#111111", "#eeeeee"]);
  const pair = await read(":root{color-scheme:light dark;--page:light-dark(#ffffff,#000000)}", "computer");
  expect(["light", "dark"].map((k) => pair.of(`Colour ${k}/page`)?.value)).toEqual([rgb(255, 255, 255), rgb(0, 0, 0)]);
  const ground = async (theme: "Light" | "Dark") => (await browser.show(page(css), { root: ".it", dark: "computer", theme })).locator(".it").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect([await ground("Dark"), await ground("Light")]).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)"]);
});

test("a theme with a switch of its own is read with the computer set the same way, from before the page loads", async () => {
  const { of } = await read(`:root{${PAGE}--edge:#dddddd} ${DARK} @media (prefers-color-scheme: dark){:root{--edge:#222222}}`);
  expect([of("Colour light/edge")?.code, of("Colour dark/edge")?.code]).toEqual(["#dddddd", "#222222"]);
  const asks = `data:text/html,${encodeURIComponent('<!doctype html><script>document.documentElement.dataset.saw=matchMedia("(prefers-color-scheme: dark)").matches</script><div class="it">Words</div>')}`;
  const saw = async (theme: "Light" | "Dark") => (await browser.show(asks, { root: ".it", dark: night, theme })).locator(":root").getAttribute("data-saw");
  expect([await saw("Dark"), await saw("Light")]).toEqual(["true", "false"]);
});

test("a page with no tokens stops the kit, and so does a dark theme that changes no colour", async () => {
  await expect(read(".card{--page:#fff}")).rejects.toThrow(/no CSS variables.*:root/);
  const said = async (css: string) => sameInBoth((await read(css)).variables, night);
  expect(await said(`:root{${PAGE}} ${DARK}`)).toBeUndefined();
  expect(await said(`:root{${PAGE}} [data-mode="dusk"]{--page:#000000}`)).toMatch(/No colour changes.*data-mode="night".*"computer"/);
  expect(sameInBoth((await read(`:root{${PAGE}} ${DARK}`, "computer")).variables, "computer")).toMatch(/No colour changes when the computer is set to dark/);
  expect(await said(`:root{${PAGE}--copy:#111111} [data-mode="night"]{--copy:#111}`)).toMatch(/No colour changes/);
  // One text in both themes, and another colour in each.
  expect(await said(`:root{color-scheme:light;--page:light-dark(#ffffff,#000000)} [data-mode="night"]{color-scheme:dark}`)).toBeUndefined();
});

test("a length in quotes, kept for a script to read, is listed with its reason and doesn't stop the kit", async () => {
  const { why, of } = await read(`:root{${PAGE}--bp:"768px";--breakpoints:640px, 768px;--sign:"~ %"} ${DARK}`);
  expect([why("--bp"), why("--breakpoints")]).toEqual([expect.stringContaining("768px"), expect.stringContaining("640px, 768px")]);
  expect(of("Size and type/sign")?.value).toBe("~ %");
});

test("the width a rule starts at may be a sum, or in any unit, or stand on the stylesheet's own tag", async () => {
  const gaps = async (css: string) => (await read(`:root{${PAGE}--gap:8px} ${DARK}${css}`)).variables.filter((v) => v.css === "--gap").map((v) => [v.name, v.value]);
  const both = [["gap/0", 8], ["gap/900", 12]];
  expect(await gaps("@media (min-width:calc(500px + 25rem)){:root{--gap:12px}}")).toEqual(both);
  expect(await gaps("@media (min-width:675pt){:root{--gap:12px}}")).toEqual(both);
  expect(await gaps('</style><style media="(min-width:900px)">:root{--gap:12px}')).toEqual(both);
});
