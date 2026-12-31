// With a high-contrast theme on, the browser repaints every ground and drops what is drawn as one: what a part draws that
// way takes the theme's own colours instead. Chromium is the engine that has it.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { angularPage, astroPage, reactPage, sveltePage, vuePage } from "./helpers.js";

test.skip(({ browserName }) => browserName !== "chromium", "only Chromium draws forced colours");

type Rgb = [number, number, number];

/** The share of a picture's pixels that are clearly not its first pixel's colour, and that first pixel. */
async function drawn(page: Page, part: Locator, clip?: { x: number; y: number; width: number; height: number }) {
  const png = await (clip ? page.screenshot({ clip }) : part.screenshot());
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    const d = context.getImageData(0, 0, img.width, img.height).data;
    let off = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - d[0]!) + Math.abs(d[i + 1]! - d[1]!) + Math.abs(d[i + 2]! - d[2]!) > 120) off++;
    return { ground: [d[0], d[1], d[2]] as [number, number, number], share: off / (d.length / 4) };
  }, png.toString("base64"));
}

const themes = [
  ["dark", [0, 0, 0]],
  ["light", [255, 255, 255]],
] as const satisfies readonly (readonly ["dark" | "light", Rgb])[];
const every = { react: reactPage, astro: astroPage, vue: vuePage, svelte: sveltePage, angular: angularPage };

for (const [scheme, ground] of themes) {
  test.describe(`a ${scheme} high-contrast theme`, () => {
    test.use({ forcedColors: "active", colorScheme: scheme, reducedMotion: "reduce" });

    for (const [framework, url] of Object.entries(every))
      test(`a stacked diagram keeps its lines and tips: ${framework}`, async ({ page }) => {
        await page.setViewportSize({ width: 700, height: 1200 });
        await page.goto(url("diagram/stacked"));
        const tip = page.locator('[data-part="diagram"] li[data-join="flow"] i[class*="tip"]').first();
        await expect(tip).toBeVisible();
        const at = (await tip.boundingBox())!;
        // The line above the tip and the tip itself, with a little ground to their left.
        const { share } = await drawn(page, tip, { x: at.x - 6, y: at.y - 8, width: 24, height: 16 });
        expect(share).toBeGreaterThan(0.05);
      });

    for (const [framework, url] of Object.entries(every))
      test(`a field shows a pointer over it, and that it is in use: ${framework}`, async ({ page }) => {
        await page.goto(url("input-box/typed"));
        const box = page.locator('[data-part="input-box"]');
        const look = () => box.evaluate((b) => [getComputedStyle(b).borderTopColor, getComputedStyle(b, "::before").color]);
        await expect(box).toBeVisible();
        const [line, prompt] = await look();
        await box.locator("textarea").hover();
        await expect.poll(async () => (await look())[0]).not.toBe(line);
        const [on, still] = await look();
        expect(still).toBe(prompt);
        await box.locator("textarea").focus();
        await expect.poll(look).toEqual([on, on]);
      });

    for (const [framework, url] of Object.entries(every))
      test(`a flow keeps its arrows, a wide diagram's lines are the theme's, and the cursor is there: ${framework}`, async ({ page }) => {
        for (const name of ["flow/flow", "flow/logged"]) {
          await page.goto(url(name));
          const second = page.locator('[data-part="flow"] > li').nth(1);
          const at = (await second.boundingBox())!;
          const { share } = await drawn(page, second, { x: at.x, y: at.y, width: 28, height: at.height });
          expect(share, name).toBeGreaterThan(0.02);
        }
        await page.goto(url("cursor/still"));
        const cursor = page.locator('[data-part="cursor"]').first();
        const box = (await cursor.boundingBox())!;
        const { share } = await drawn(page, cursor, { x: box.x - box.width, y: box.y, width: box.width * 2, height: box.height });
        expect(share).toBeGreaterThan(0.3);
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.goto(url("diagram/lanes"));
        const ink = scheme === "dark" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)";
        const strokes = await page.locator('[data-part="diagram"] svg').locator('[class*="flow"], [class*="logged"], [class*="head"]').evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e)).map((c) => (c.stroke === "none" ? c.fill : c.stroke)))]);
        expect(strokes).toEqual([ink]);
      });

    for (const [framework, url] of [["react", reactPage], ["astro", astroPage]] as const)
      test(`a portrait draws on the theme's own ground: ${framework}`, async ({ page }) => {
        await page.goto(url("word-portrait/bust"));
        const portrait = page.locator('[data-part="word-portrait"]');
        await page.waitForTimeout(1500);
        const got = await drawn(page, portrait);
        expect(got.ground).toEqual(ground);
        expect(got.share).toBeGreaterThan(0.01);
      });
  });
}

test("a portrait's picture at rest, without JavaScript, is there in a dark high-contrast theme on a page that is light", async ({ browser, page }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, forcedColors: "active", colorScheme: "dark" });
  const plain = await context.newPage();
  await plain.goto("http://localhost:4403/portraits/");
  // It is a plain grey square, which multiplied into a black page would be black, as the heading's ground over it is.
  const { ground, share } = await drawn(page, plain.locator("[data-one] img"));
  expect(ground).toEqual([0, 0, 0]);
  expect(share).toBeGreaterThan(0.8);
  await context.close();
});

test.describe("a high-contrast theme that comes and goes", () => {
  test.use({ reducedMotion: "reduce", colorScheme: "light" });
  for (const [framework, url] of [["react", reactPage], ["astro", astroPage]] as const)
    test(`a portrait is drawn again each time: ${framework}`, async ({ page }) => {
      await page.goto(url("word-portrait/bust"));
      const portrait = page.locator('[data-part="word-portrait"]');
      await page.waitForTimeout(1500);
      const own = (await drawn(page, portrait)).ground;
      for (const [forcedColors, colorScheme, ground] of [
        ["active", "dark", [0, 0, 0]],
        ["active", "light", [255, 255, 255]],
        ["active", "dark", [0, 0, 0]],
        ["none", "light", own],
      ] as const) {
        await page.emulateMedia({ forcedColors, colorScheme });
        await expect.poll(async () => (await drawn(page, portrait)).ground, { message: `${forcedColors}, ${colorScheme}` }).toEqual(ground);
      }
    });
});
