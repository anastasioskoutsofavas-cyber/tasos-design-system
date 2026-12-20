// A caller's class beats an atom's own rules, and so does a site's own rule for an element, in both frameworks and
// whatever order the stylesheets load in: every rule an atom writes weighs nothing. The Astro atoms' styles are global,
// so Astro adds no attribute to them.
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

const sites = [
  ["React", "http://localhost:4402/site.html"],
  ["Astro", "http://localhost:4403/site/"],
] as const;

for (const [framework, url] of sites) {
  test(`${framework}: a site's own rule for an element beats the atom's rule, as a caller's class does`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator("[data-part='link']")).toHaveCSS("color", "rgb(0, 128, 0)");
    await expect(page.locator("[data-part='key']")).toHaveCSS("color", "rgb(0, 0, 255)");
    await expect(page.locator("[data-part='text-field']")).toHaveCSS("color", "rgb(128, 0, 128)");
    await expect(page.locator("[data-part='theme-switch']")).toHaveCSS("background-color", "rgb(255, 165, 0)");
  });
}
