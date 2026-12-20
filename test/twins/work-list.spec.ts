// A work list numbers its items from where it starts, and as cards runs as many to a row as the page gives: four on a
// tablet's width, two on a phone, each card square. The same in React and Astro.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

/** Each item's box, in the list's order, once the list is drawn. */
async function boxes(page: Page, id: string) {
  const items = page.locator(`[data-case="${id}"] [data-part="work-list"] > [data-part="work-item"]`);
  await expect(items.first()).toBeVisible();
  return items.evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { top: Math.round(r.top), width: r.width, height: r.height };
    }),
  );
}

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: a work list numbers its items from its start`, async ({ page }) => {
    await page.goto(url("work-list/rows"));
    const numbers = page.locator("[data-part='work-list'] [data-part='work-item-number']");
    await expect(numbers).toHaveText(["1", "2", "3"]);
    await page.goto(url("work-list/start"));
    await expect(numbers).toHaveText(["7", "8", "9"]);
    await expect(page.locator("ul[role='list'][data-part='work-list'] > li[data-part='work-item']")).toHaveCount(3);
  });

  test(`${framework}: as cards, the work runs as many to a row as the page gives`, async ({ page }) => {
    await page.goto(url("work-list/cards"));
    const tops = (await boxes(page, "work-list/cards")).map((b) => b.top);
    expect(tops.slice(0, 4).every((t) => t === tops[0])).toBe(true);
    expect(tops[4]).toBeGreaterThan(tops[0]);
  });

  test.describe(`${framework} on a phone`, () => {
    test.use({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });

    test(`${framework}: on a phone the cards run two to a row, each square`, async ({ page }) => {
      await page.goto(url("work-list/cards"));
      const all = await boxes(page, "work-list/cards");
      expect(all[1].top).toBe(all[0].top);
      expect(all[2].top).toBeGreaterThan(all[0].top);
      for (const b of all) expect(b.width).toBeCloseTo(b.height, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });
  });
}
