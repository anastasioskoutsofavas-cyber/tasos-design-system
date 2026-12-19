import { expect, test } from "@playwright/test";
import { frames, settled } from "./helpers.js";

const ENGINE = "/test/browser/pages/engine.html";
const ELEMENT = "/test/browser/pages/element.html";

test.describe("the <word-portrait> element", () => {
  test("draws the same pixels as the engine", async ({ page }) => {
    const engine = await settled(page, ENGINE);
    expect(await settled(page, ELEMENT)).toBe(engine);
  });

  test("reads its words from a JSON script", async ({ page }) => {
    const engine = await settled(page, ENGINE);
    expect(await settled(page, `${ELEMENT}?data=json`)).toBe(engine);
  });

  test("keeps one engine when moved", async ({ page }) => {
    // The same theme change, on an element left in place and on one taken out and put back: the same frames drawn.
    const count = async (path: string) => {
      await settled(page, path);
      await frames(page);
      const before = await page.evaluate(() => window.fills());
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
      await frames(page);
      return (await page.evaluate(() => window.fills())) - before;
    };
    const stayed = await count(ELEMENT);
    expect(stayed).toBeGreaterThan(0);
    expect(await count(`${ELEMENT}?move=1`)).toBe(stayed);
  });

  test("takes light between 0 and 1", async ({ page }) => {
    const full = await settled(page, ENGINE);
    expect(await settled(page, `${ELEMENT}?light=2`)).toBe(full);
    expect(await settled(page, `${ELEMENT}?light=abc`)).toBe(full);
    expect(await settled(page, `${ELEMENT}?light=0.5`)).not.toBe(full);
  });

  test("shows its still picture until it draws", async ({ page }) => {
    await page.goto(`${ELEMENT}?still=1&wait=1`);
    const still = page.locator("word-portrait img[slot=still]");
    await expect(still).toBeVisible();
    await page.evaluate(() => window.give());
    await expect(page.locator("word-portrait")).toHaveAttribute("data-drawn", "");
    await expect(still).toBeHidden();
  });

  test("names its picture for screen readers", async ({ page }) => {
    await settled(page, ELEMENT);
    await expect(page.getByRole("img", { name: "A ring drawn in words" })).toHaveCount(1);
  });
});
