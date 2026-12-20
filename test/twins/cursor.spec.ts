// The cursor blinks, unless it is asked to hold still, or the visitor has asked for less motion. In both frameworks.
import { expect, test, type Page } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

const animation = (page: Page) => page.locator("[data-part='cursor']").evaluate((e) => getComputedStyle(e).animationName);

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: the cursor blinks`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(url("cursor/blinking"));
    expect(await animation(page)).not.toBe("none");
  });

  test(`${framework}: the cursor holds still when asked`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(url("cursor/still"));
    expect(await animation(page)).toBe("none");
  });

  test(`${framework}: the cursor holds still under reduced motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(url("cursor/blinking"));
    expect(await animation(page)).toBe("none");
  });
}
