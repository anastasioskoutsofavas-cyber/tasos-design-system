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
