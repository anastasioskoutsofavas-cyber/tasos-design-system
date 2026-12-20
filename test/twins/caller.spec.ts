// A caller's class beats an atom's own rules, in both frameworks and whatever order the stylesheets load in. A site's
// own rule for an element beats an atom's looks, which weigh nothing, but not its layout, which weighs two element
// names. The Astro atoms' styles are global, so Astro adds no attribute to them.
import { expect, test } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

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
  test(`${framework}: a site's own rule for an element beats an atom's looks`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator("[data-part='link']")).toHaveCSS("color", "rgb(0, 128, 0)");
    await expect(page.locator("[data-part='key']")).toHaveCSS("color", "rgb(0, 0, 255)");
    await expect(page.locator("[data-part='text-field']")).toHaveCSS("color", "rgb(128, 0, 128)");
    await expect(page.locator("[data-part='theme-switch']")).toHaveCSS("background-color", "rgb(255, 165, 0)");
  });

  test(`${framework}: a site's own rule for an element doesn't move an atom`, async ({ page }) => {
    await page.goto(url);
    // The site sets a key's margin and padding to 9px: the key keeps none, as on its own page.
    const key = page.locator("[data-part='key']");
    await expect(key).toHaveCSS("margin-left", "0px");
    await expect(key).toHaveCSS("padding-left", "0px");
  });
}

// A part that draws no border turns off its width as well as its style, as `border: 0` does: a caller's class that asks
// only for a style still draws no line.
const borderless = [
  ["question-picker/plain", "question-picker"],
  ["text-field/empty", "text-field"],
  ["theme-switch/light", "theme-switch"],
  ["view-switch/first", "view-switch-view"],
] as const;

for (const [id, part] of borderless) {
  test(`${id}: a caller's class that sets only a border's style draws none`, async ({ page }) => {
    for (const url of [reactPage(id), astroPage(id)]) {
      await page.goto(url);
      const el = page.locator(`[data-case="${id}"] [data-part="${part}"]`).first();
      await page.addStyleTag({ content: ".only-style { border-bottom-style: solid; }" });
      await el.evaluate((node) => node.classList.add("only-style"));
      await expect(el, url).toHaveCSS("border-bottom-width", "0px");
    }
  });
}
