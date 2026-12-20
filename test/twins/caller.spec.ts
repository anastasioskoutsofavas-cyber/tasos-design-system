// A caller's class beats an atom's own rules. In React, whatever order the stylesheets load in, as every rule an atom
// writes weighs nothing. In Astro, when the caller styles the atom the Astro way, from its own scoped style: Astro
// adds one attribute to every scoped rule, the atom's and the caller's alike, and the caller's class still outweighs.
import { expect, test } from "@playwright/test";

const callers = [
  ["React", "http://localhost:4402/caller.html"],
  ["Astro", "http://localhost:4403/caller/"],
] as const;

for (const [framework, url] of callers) {
  test(`${framework}: a caller's class sets the cursor's colour and size`, async ({ page }) => {
    await page.goto(url);
    const cursor = page.locator("[data-part='cursor']");
    await expect(cursor).toHaveCSS("background-color", "rgb(255, 0, 0)");
    await expect(cursor).toHaveCSS("width", "40px");
  });
}
