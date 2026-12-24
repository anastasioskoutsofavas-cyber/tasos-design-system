// Whether words were drawn in the font they name. The files here are one real font under names of our own.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openBrowser, otherFont } from "../scripts/browser.mjs";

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
