import type { Page } from "@playwright/test";

/** Loads a test page and waits for its first draw, the fonts, and two frames more, so the canvas holds still. */
export async function settled(page: Page, path: string) {
  await page.goto(path);
  await page.locator("body[data-drawn]").waitFor({ state: "attached" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  return page.evaluate(() => window.pixels());
}

/** Two frames and a little more: long enough for anything a change set off to draw. */
export const frames = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 300)))));
