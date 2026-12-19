import { expect, test, type Page } from "@playwright/test";

const ENGINE = "/test/browser/pages/engine.html";

/** Waits for the first draw, the fonts, and two frames more, so the canvas holds still. */
export async function settled(page: Page, path: string) {
  await page.goto(path);
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  return page.evaluate(() => window.pixels());
}

const nextFrames = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 200)))));

test.describe("the engine", () => {
  test("draws once, then calls onFirstDraw exactly once", async ({ page }) => {
    await settled(page, ENGINE);
    await nextFrames(page);
    await expect(page.locator("body")).toHaveAttribute("data-drawn", "1");
    // Letters, not an empty page: a good share of the canvas isn't the paper's white.
    const inked = await page.evaluate(() => {
      const c = document.querySelector("canvas")!;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 200) n++;
      return n;
    });
    expect(inked).toBeGreaterThan(500);
  });

  test("draws again in the new colours when the page switches to dark", async ({ page }) => {
    const light = await settled(page, ENGINE);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await expect.poll(() => page.evaluate(() => window.pixels())).not.toBe(light);
    const corner = await page.evaluate(() => [...document.querySelector("canvas")!.getContext("2d")!.getImageData(0, 0, 1, 1).data]);
    expect(corner).toEqual([0x1e, 0x1e, 0x1e, 255]);
  });

  test("reads any CSS colour as the browser does", async ({ page }) => {
    const hex = await settled(page, `${ENGINE}?css=hex`);
    const other = await settled(page, `${ENGINE}?css=rgb`);
    expect(other).toBe(hex);
  });

  test("falls back to the defaults where the page sets no colour", async ({ page }) => {
    const hex = await settled(page, `${ENGINE}?css=hex`);
    const none = await settled(page, `${ENGINE}?css=none`);
    expect(none).toBe(hex);
  });

  test("stops listening when destroyed", async ({ page }) => {
    const before = await settled(page, ENGINE);
    await page.evaluate(() => {
      window.portrait.destroy();
      document.documentElement.setAttribute("data-theme", "dark");
    });
    await page.mouse.move(200, 100);
    await nextFrames(page);
    expect(await page.evaluate(() => window.pixels())).toBe(before);
  });

  test("refuses a bad colour after a good one", async ({ page }) => {
    await settled(page, ENGINE);
    const got = await page.evaluate(() => [window.resolveColour("#123456", "#ffffff"), window.resolveColour("nope", "#ffffff")]);
    expect(got).toEqual(["#123456", "#ffffff"]);
  });

  test("takes a translucent colour as opaque, and a transparent one as unset", async ({ page }) => {
    await settled(page, ENGINE);
    const got = await page.evaluate(() => [
      window.resolveColour("rgb(255 0 0 / 0.5)", "#ffffff"),
      window.resolveColour("transparent", "#ffffff"),
    ]);
    expect(got).toEqual(["#ff0000", "#ffffff"]);
  });
});
