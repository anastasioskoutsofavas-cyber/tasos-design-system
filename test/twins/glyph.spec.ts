// A glyph is drawn, not read: screen readers skip it, and copied text leaves it out, as it leaves out the glyphs the
// system draws with ::before. In both frameworks.
import { expect, test } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: a glyph is hidden from screen readers and left out of copied text`, async ({ page }) => {
    await page.goto(url("glyph/done"));
    const glyph = page.locator("[data-part='glyph']");
    await expect(glyph).toHaveText("✓");
    await expect(glyph).toHaveAttribute("aria-hidden", "true");
    await page.locator("body").click();
    await page.keyboard.press("ControlOrMeta+A");
    expect(await page.evaluate(() => getSelection()!.toString())).not.toContain("✓");
  });
}
