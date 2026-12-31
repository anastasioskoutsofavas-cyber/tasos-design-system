// The input box as it is used. Under a pointer its two lines take the action colour, only over the field, where a press
// starts typing, so what lights up is what can be typed in. While the field has the focus its ❯ takes it too, pointer or
// not. In every framework, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, compiledPages, reactPage } from "./helpers.js";

const pages = [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const;
const themes = [
  ["typed", { rest: "rgb(102, 102, 102)", ink: "rgb(0, 0, 0)", over: "rgb(29, 115, 116)" }],
  ["dark", { rest: "rgb(168, 168, 168)", ink: "rgb(228, 228, 228)", over: "rgb(97, 212, 213)" }],
] as const;

const drawn = (page: Page) =>
  page.locator('[data-part="input-box"]').evaluate((box) => {
    const { borderTopColor, borderBottomColor } = getComputedStyle(box);
    return [borderTopColor, borderBottomColor, getComputedStyle(box, "::before").color];
  });

for (const [framework, url] of pages)
  for (const [name, { rest, ink, over }] of themes)
    test(`${framework}: a field under a pointer, in use and left again, ${name}`, async ({ page }) => {
      await page.goto(url(`input-box/${name}`));
      const field = page.locator('[data-part="input-box"] textarea');
      await expect.poll(() => drawn(page)).toEqual([rest, rest, ink]);
      await field.hover();
      await expect.poll(() => drawn(page)).toEqual([over, over, ink]);
      // Beside the field, over the ❯, a press types nothing: the box is at rest.
      const box = (await page.locator('[data-part="input-box"]').boundingBox())!;
      await page.mouse.move(box.x + 2, box.y + box.height / 2);
      await expect.poll(() => drawn(page)).toEqual([rest, rest, ink]);
      // In use, with the pointer beside it, then over it; and at rest again once it's left.
      await field.focus();
      await expect.poll(() => drawn(page)).toEqual([over, over, over]);
      await field.hover();
      await expect.poll(() => drawn(page)).toEqual([over, over, over]);
      await page.mouse.move(box.x + 2, box.y + box.height / 2);
      await field.blur();
      await expect.poll(() => drawn(page)).toEqual([rest, rest, ink]);
    });

test("on a touch screen, where a press would leave it on, there is no state for a pointer, only the one for a field in use", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: test.info().project.name.endsWith("chromium"), viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(reactPage("input-box/typed"));
  test.skip(await page.evaluate(() => matchMedia("(hover: hover)").matches), "this browser says it has a pointer that hovers");
  const field = page.locator('[data-part="input-box"] textarea');
  await field.tap();
  await expect.poll(() => drawn(page)).toEqual(Array(3).fill("rgb(29, 115, 116)"));
  await field.blur();
  await expect.poll(() => drawn(page)).toEqual(["rgb(102, 102, 102)", "rgb(102, 102, 102)", "rgb(0, 0, 0)"]);
  await context.close();
});
