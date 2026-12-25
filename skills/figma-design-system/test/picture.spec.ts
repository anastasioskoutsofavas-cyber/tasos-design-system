// The picture of a part is all of it, with room round it, wherever it is on the page and however large.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";
import { pictureOf } from "../scripts/generate.mjs";
import { boxOf } from "../scripts/parts.mjs";

let browser: Awaited<ReturnType<typeof openBrowser>>;
test.beforeAll(async () => void (browser = await openBrowser()));
test.afterAll(() => browser.close());

/** Shows one box on a grey page and takes its picture: its size, and its colour at some points, in the page's pixels from the picture's corner. */
async function taken(css: string, points: [number, number][]) {
  const page = await browser.show(`data:text/html,${encodeURIComponent(`<!doctype html><style>body{margin:0;background:#808080} .it{background:#ff0000;outline:4px solid #0000ff} ${css}</style><div class="it"></div>`)}`, { root: ".it", dark: { class: "dark" } });
  const png = await pictureOf(page, await boxOf(page, ".it"));
  return page.evaluate(async ({ src, points }) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const c = document.createElement("canvas");
    Object.assign(c, { width: image.width, height: image.height });
    const at = c.getContext("2d")!;
    at.drawImage(image, 0, 0);
    const named: Record<string, string> = { "255,0,0": "part", "0,0,255": "ring", "128,128,128": "page" };
    return { size: [image.width / 2, image.height / 2], seen: points.map(([x, y]) => named[[...at.getImageData(x * 2, y * 2, 1, 1).data].slice(0, 3).join()] ?? "nothing") };
  }, { src: `data:image/png;base64,${png.toString("base64")}`, points });
}

for (const [where, css, w, h] of [
  ["in the middle of the window", "margin:100px;width:200px;height:50px", 200, 50],
  ["against the page's edge", "width:200px;height:50px", 200, 50],
  ["taller than the window", "margin:20px;width:200px;height:1500px", 200, 1500],
  ["wider than the window, at its edge", "width:1600px;height:50px", 1600, 50],
  ["below the window", "margin:2000px 40px 0;width:200px;height:50px", 200, 50],
] as const) {
  test(`a part ${where}`, async () => {
    const { size, seen } = await taken(`.it{${css}}`, [[2, 2], [6, 6], [10, 10], [8 + w - 2, 8 + h - 2], [8 + w + 2, 8 + h + 2], [8 + w + 6, 8 + h + 6]]);
    expect(size).toEqual([w + 16, h + 16]);
    expect(seen).toEqual(["page", "ring", "part", "part", "ring", "page"]);
  });
}

test("a picture the browser can't take is said in one line, without what its driver adds", async () => {
  const page = await browser.show("data:text/html,<!doctype html><div class=it>Words</div>", { root: ".it", dark: { class: "dark" } });
  const box = await boxOf(page, ".it");
  page.setDefaultTimeout(1);
  await expect(pictureOf(page, box)).rejects.toThrow(/^The browser took no picture of it: page\.screenshot: Timeout 1ms exceeded\.$/);
});
