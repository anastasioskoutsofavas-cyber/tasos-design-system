// Whether words were drawn in the font they name. The files here are one real font under names of our own.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openBrowser, otherFont } from "../scripts/browser.mjs";
import type { TextStyle } from "../scripts/kit-format.mjs";
import { measure } from "../scripts/measure.mjs";
import { layersOf, type PartMap } from "../scripts/parts.mjs";
import { readTokens } from "../scripts/read-tokens.mjs";
import { tiesOf } from "../scripts/ties.mjs";

let browser: Awaited<ReturnType<typeof openBrowser>>;
test.beforeAll(async () => void (browser = await openBrowser()));
test.afterAll(() => browser.close());

const file = readFileSync(new URL("../../../website/src/fonts/jetbrains-mono-latin-700.woff2", import.meta.url)).toString("base64");
const face = (name: string, src = `url(data:font/woff2;base64,${file})`) => `@font-face{font-family:${name};src:${src}}`;
const drawnIn = async (css: string, family: string) => {
  const url = `data:text/html,${encodeURIComponent(`<!doctype html><style>${css}</style><p class="it">Words</p>`)}`;
  return otherFont(await browser.show(url, { root: ".it", dark: { class: "dark" } }), ".it", family);
};

test("a font the page loads passes, whatever its file calls it", async () => {
  expect(await drawnIn(`${face('"Fern Sans"')} .it{font-family:"Fern Sans"}`, "Fern Sans")).toBeUndefined();
  expect(await drawnIn(`${face("Fern")} .it{font-family:fern}`, "fern")).toBeUndefined();
});

test("another font the page loads is still another font", async () => {
  expect(await drawnIn(`${face('"Moss Serif"')} .it{font-family:"Fern Sans","Moss Serif"}`, "Fern Sans")).toMatch(/JetBrains Mono/);
  expect(await drawnIn(`${face('"Fern Sans"', "url(data:font/woff2;base64,AAAA)")}${face('"Moss Serif"')} .it{font-family:"Fern Sans","Moss Serif"}`, "Fern Sans")).toMatch(/JetBrains Mono/);
});

const dark = { class: "dark" };
const address = (css: string, html: string) => `data:text/html,${encodeURIComponent(`<!doctype html><style>${css}</style>${html}`)}`;

test("words in an element with no box of its own are looked at too, and it is left as it was", async () => {
  const page = await browser.show(address(`${face('"Moss Serif"')} .it{display:contents;font-family:"Fern Sans","Moss Serif"}`, '<p class="it" style="color:red">Words</p>'), { root: ".it", dark });
  expect(await otherFont(page, ".it", "Fern Sans")).toMatch(/JetBrains Mono/);
  expect(await page.locator(".it").getAttribute("style")).toBe("color:red");
});

test.describe("a list that starts with a font that comes with a computer", () => {
  const url = address(
    `${face('"Fern Sans"')}${face('"Moss Mono"')} @layer base{:root{--font-ui:system-ui, "Segoe UI", sans-serif}} @media all{body{font-family:var(--font-ui)}}
    .code{font:400 12px/16px ui-monospace, Menlo, monospace} .lost{font-family:var(--none, Georgia, serif)} .named{font-family:"Moss Mono", system-ui} .window{font-family:ui-monospace, Menlo, "Moss Mono", monospace}`,
    '<p class="it">Words</p><p class="window">Words</p><code class="code">Words</code><button>Words</button><p class="lost">Words</p><p class="named">Words</p>',
  );

  test("is drawn in the one a person chose for its kind, wherever it is written, and each value says so", async () => {
    const chosen = await openBrowser({ fonts: { "sans-serif": "Fern Sans", monospace: "Moss Mono", serif: "Fern Sans" } });
    try {
      const { variables } = await readTokens(chosen, [{ url, root: ".it" }], dark);
      expect(variables).toEqual([expect.objectContaining({ key: "Size and type/font-ui", value: "Fern Sans", code: 'system-ui, "Segoe UI", sans-serif', about: expect.stringMatching(/Fern Sans.*chosen/) })]);
      const page = await chosen.show(url, { root: ".it", dark });
      const font = async (selector: string) => {
        const { value, tie, plain } = (await tiesOf(page, selector, "text", variables, "Light")).fields.fontFamily;
        return [value, tie ?? plain, await otherFont(page, selector, String(value))];
      };
      expect(await font(".it")).toEqual(["Fern Sans", "Size and type/font-ui", undefined]);
      expect(await font(".code")).toEqual(["Moss Mono", expect.stringMatching(/^chosen for Figma, in place of: font[^"]* ui-monospace, Menlo, monospace$/), undefined]);
      expect(await font("button")).toEqual(["Fern Sans", "chosen for Figma, in place of: the browser's own", undefined]);
      expect(await font(".lost")).toEqual(["Fern Sans", "chosen for Figma, in place of: font-family: var(--none, Georgia, serif)", undefined]);
      expect(await font(".named")).toEqual(["Moss Mono", 'font-family: "Moss Mono", system-ui', undefined]);
    } finally {
      await chosen.close();
    }
  });

  test("stops the kit when no one has chosen, and says what to ask", async () => {
    const page = await browser.show(url, { root: ".it", dark });
    await expect(measure(page, ".it", "text")).rejects.toThrow(/^system-ui comes with a computer.*Ask.*fonts: \{ "sans-serif": "Inter" \}/);
    await expect(measure(page, ".code", "text")).rejects.toThrow(/fonts: \{ "monospace"/);
  });

  test("needs no choice where the page loads one of its own behind those only some computers have", async () => {
    const page = await browser.show(url, { root: ".it", dark });
    expect((await measure(page, ".window", "text")).fields.fontFamily).toEqual({ value: "Moss Mono", plain: 'font-family: ui-monospace, Menlo, "Moss Mono", monospace' });
    expect(await otherFont(page, ".window", "Moss Mono")).toBeUndefined();
  });
});

test("a font is tied to its token though another in the list is written in another script", async () => {
  const url = address(`${face('"Fern Sans"')}:root{--font-ui:"Fern Sans","ヒラギノ角ゴ ProN W3",sans-serif} .it{font-family:var(--font-ui)}`, '<p class="it">Words</p>').replace("text/html", "text/html;charset=utf-8");
  const { variables } = await readTokens(browser, [{ url, root: ".it" }], dark);
  const page = await browser.show(url, { root: ".it", dark });
  expect((await tiesOf(page, ".it", "text", variables, "Light")).fields.fontFamily).toEqual({ value: "Fern Sans", tie: "Size and type/font-ui" });
});

test("words whose weight the page has no file for have the one the browser drew them in, and it is said", async () => {
  const faces = (...weights: (number | string)[]) => weights.map((w) => face('"Fern Sans"').replace("}", `;font-weight:${w}}`)).join("");
  const map = { key: "it", name: "It", level: "Atoms", about: "", looks: { Theme: ["Light", "Dark"] }, story: "", root: ".it", props: [], tree: { name: "it", kind: "frame", layers: [{ name: "words", kind: "text", style: "It" }] } } as PartMap;
  const got = async (has: string, weight: number) => {
    const page = await browser.show(address(`${has} .it{font:16px/20px "Fern Sans";font-weight:${weight}}`, '<p class="it">Words</p>'), { root: ".it", dark });
    const styles = new Map<string, TextStyle>();
    const { note } = (await layersOf({ page, map, look: { Theme: "Light" }, variables: [], styles, parts: [] })).layers![0];
    return { note, ...styles.get("style/It")!.fields.fontWeight };
  };
  expect(await got(faces(400, 700), 700)).toEqual({ note: undefined, value: 700, plain: "font-weight: 700" });
  expect(await got(faces("100 900"), 600)).toMatchObject({ note: undefined, value: 600 });
  expect(await got(faces(400, 700), 600)).toEqual({
    note: "Its CSS asks for Fern Sans in 600, and the page has it in 400 and 700 only: it is drawn in 700, as the browser does.",
    value: 700, plain: "font-weight: 600, which the page has no file for",
  });
  // The browser looks first where a reader would miss it least: up to 500 for a regular, else further the same way.
  for (const [has, weight, drawn] of [[[300, 500, 700], 400, 500], [[300, 700], 400, 300], [[300, 700], 500, 300], [[200, 400], 300, 200], [["300 500", 900], 600, 900], [[400], 300, 400]] as const) {
    expect([weight, (await got(faces(...has), weight)).value]).toEqual([weight, drawn]);
  }
  // It makes a heading in a font of one weight bolder itself, which Figma can't.
  expect(await got(faces(400), 700)).toMatchObject({ value: 400, note: expect.stringMatching(/drawn in 400.*browser thickens.*Load that weight/) });
});
